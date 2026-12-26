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
  // 選べる数量の上限(在庫と、1回の注文で買える数の、小さいほう)。
  maxSelectable: number;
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

// 合計は、価格 × 数量 + 送料(FR-032)。送料は、数量を増やしても変わらない(数量の上限が、1個の荷物で送れる数のため。FR-025)。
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

// 選べる数量の上限。在庫の数と、1回の注文で買える数(FR-025、FR-026)の、小さいほう。
export function maxSelectableQuantity(product: {
  stock: number | null;
  maxQuantity: number;
}): number {
  return Math.max(
    1,
    Math.min(product.maxQuantity, product.stock ?? product.maxQuantity),
  );
}
