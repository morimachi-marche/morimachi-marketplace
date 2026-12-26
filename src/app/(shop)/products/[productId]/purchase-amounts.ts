// 商品ページ(SCR-009)で、お届け先と数量から、送料と合計を決める(FR-032)。
// ブラウザで動く部品(purchase.tsx)が使うため、サーバーだけの処理を読み込まない。
// 送料の額そのものは、サーバーが、商品と送料のモジュールの処理で求めて渡す(purchase-delivery.ts)。ここでは、渡された額を選び、足すだけにする。

// お届けの形と、送料。
// pickup: 店で受け取る商品(送料がない)。free: 送料無料。flat: 全国一律の額。
// regional: 地域別。fees は、JIS X 0401 の番号の順(47件)の、都道府県ごとの額。求められない都道府県は null。
// unknown: 求められない(額を示さない)。
export type PurchaseDelivery =
  | { kind: "pickup" }
  | { kind: "free" }
  | { kind: "flat"; amount: number }
  | {
      kind: "regional";
      fees: readonly (number | null)[];
      min: number;
      max: number;
    }
  | { kind: "unknown" };

export type PurchaseProduct = {
  // 価格(税込み)。
  price: number;
  // 数え方(袋、個など)。
  unitLabel: string;
  // 選べる数量の上限(在庫の数。数量の上限を入れた商品では、上限との小さいほう)。
  maxSelectable: number;
  // 選べる数量を決めているもの。cap は、森びとが入れた数量の上限。stock は、在庫の数。
  // ceiling は、どの商品にもある、1回の注文の上限(ORDER_QUANTITY_MAX)。
  limitedBy: QuantityLimit;
  // まとめて買うと送料無料になる数。使わない商品は null。
  freeShippingFrom: number | null;
  delivery: PurchaseDelivery;
};

// 今の選び方で決まる、商品の額、送料、合計。
// shipping: 送料の額(送料無料と、店で受け取る商品は0)。決まっていないときは null。
// total: 合計。送料が決まっていないときは null(送料を0円として合計を作らない)。
// reason: 決まっていない理由。needsPrefecture は、お届け先を選んでいない。unavailable は、額を求められない。
export type PurchaseAmounts = {
  subtotal: number;
  shipping: number | null;
  total: number | null;
  reason: "needsPrefecture" | "unavailable" | null;
};

// 合計は、価格 × 数量 + 送料(FR-032)。送料は、数量を増やしても変わらない。
// 数量が、送料無料になる数以上のときは、全国一律と地域別の商品の送料を、0円にする(お届け先を選ぶ前でも決まる)。
// prefectureCode は、選んだ都道府県の番号(JIS X 0401)。選んでいないときは null。
export function purchaseAmounts(
  product: PurchaseProduct,
  quantity: number,
  prefectureCode: number | null,
): PurchaseAmounts {
  const subtotal = product.price * quantity;
  const fixed = (shipping: number): PurchaseAmounts => ({
    subtotal,
    shipping,
    total: subtotal + shipping,
    reason: null,
  });
  const undecided = (
    reason: "needsPrefecture" | "unavailable",
  ): PurchaseAmounts => ({ subtotal, shipping: null, total: null, reason });
  const charged =
    product.delivery.kind === "flat" || product.delivery.kind === "regional";
  if (charged && reachesFreeShipping(product, quantity)) {
    return fixed(0);
  }
  switch (product.delivery.kind) {
    case "pickup":
    case "free":
      return fixed(0);
    case "flat":
      return fixed(product.delivery.amount);
    case "regional": {
      if (prefectureCode === null) {
        return undecided("needsPrefecture");
      }
      const fee = product.delivery.fees[prefectureCode - 1];
      return typeof fee === "number" ? fixed(fee) : undecided("unavailable");
    }
    default:
      return undecided("unavailable");
  }
}

// 数量が、送料無料になる数に届いているか。
export function reachesFreeShipping(
  product: Pick<PurchaseProduct, "freeShippingFrom">,
  quantity: number,
): boolean {
  return (
    product.freeShippingFrom !== null && quantity >= product.freeShippingFrom
  );
}

// あと何個で送料無料になるか。使わない商品、もう届いている数量、選べる数量では届かない商品は null。
export function untilFreeShipping(
  product: PurchaseProduct,
  quantity: number,
): number | null {
  const from = product.freeShippingFrom;
  if (
    from === null ||
    (product.delivery.kind !== "flat" &&
      product.delivery.kind !== "regional") ||
    quantity >= from ||
    from > product.maxSelectable
  ) {
    return null;
  }
  return from - quantity;
}

export type QuantityLimit = "cap" | "stock" | "ceiling";

// どの商品にもある、1回の注文の数量の上限。森びとが入れられる上限の最大(モジュールの MAX_QUANTITY_MAX)と同じにする。
// 在庫が多い商品で、桁の違う数量の注文と、支払いの額の上限を超える注文を作らせないためである。
export const ORDER_QUANTITY_MAX = 99;

// 選べる数量の上限。在庫の数まで(FR-026)。数量の上限(FR-025)を入れた商品では、上限との小さいほう。
// どちらも、ORDER_QUANTITY_MAX を超えない。
export function maxSelectableQuantity(product: {
  stock: number | null;
  maxQuantity: number | null;
}): { maxSelectable: number; limitedBy: QuantityLimit } {
  const cap = product.maxQuantity;
  const stock = product.stock ?? 1;
  if (cap !== null && cap <= stock) {
    return { maxSelectable: Math.max(1, cap), limitedBy: "cap" };
  }
  if (stock > ORDER_QUANTITY_MAX) {
    return { maxSelectable: ORDER_QUANTITY_MAX, limitedBy: "ceiling" };
  }
  return { maxSelectable: Math.max(1, stock), limitedBy: "stock" };
}
