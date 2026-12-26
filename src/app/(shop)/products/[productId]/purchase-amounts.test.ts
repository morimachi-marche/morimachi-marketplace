import { describe, expect, it } from "vitest";

import {
  maxSelectableQuantity,
  ORDER_QUANTITY_MAX,
  purchaseAmounts,
  type PurchaseDelivery,
  type PurchaseProduct,
  untilFreeShipping,
} from "./purchase-amounts";

// 商品ページで、お届け先と数量から決まる、商品の額、送料、合計(FR-032)を確かめる。
// 地域別の送料の額そのものは、src/modules/product/shipping-fee.test.ts で確かめる。
// 運賃表の本物の額を使う確かめは、purchase-delivery.test.ts にある。

const TOKYO = 13;
const OKINAWA = 47;

const product = (
  delivery: PurchaseDelivery,
  freeShippingFrom: number | null = null,
  maxSelectable = 3,
): PurchaseProduct => ({
  price: 1000,
  unitLabel: "箱",
  maxSelectable,
  limitedBy: "stock",
  freeShippingFrom,
  delivery,
});

// 東京都は 940円、沖縄県は 1,460円、ほかは求められない(null)とした、仮の地域別の送料。
const regionalFees = Array.from({ length: 47 }, (_, index) =>
  index + 1 === TOKYO ? 940 : index + 1 === OKINAWA ? 1460 : null,
);
const regional: PurchaseDelivery = {
  kind: "regional",
  fees: regionalFees,
  min: 940,
  max: 1460,
};

describe("商品ページの合計(FR-032)", () => {
  it("地域別の送料の商品は、お届け先を選ぶまで、送料と合計を決めない", () => {
    expect(purchaseAmounts(product(regional), 2, null)).toEqual({
      subtotal: 2000,
      shipping: null,
      total: null,
      reason: "needsPrefecture",
    });
  });

  it("地域別の送料の商品は、選んだ都道府県への送料を、価格と数量の積に足す", () => {
    expect(purchaseAmounts(product(regional), 1, TOKYO)).toEqual({
      subtotal: 1000,
      shipping: 940,
      total: 1940,
      reason: null,
    });
    expect(purchaseAmounts(product(regional), 3, OKINAWA)).toEqual({
      subtotal: 3000,
      shipping: 1460,
      total: 4460,
      reason: null,
    });
  });

  it("送料は、数量を増やしても、1回分のままである(FR-025)", () => {
    const one = purchaseAmounts(product(regional), 1, TOKYO);
    const three = purchaseAmounts(product(regional), 3, TOKYO);
    expect(three.shipping).toBe(one.shipping);
    expect(three.total).toBe(3 * 1000 + 940);
  });

  it("送料を求められない都道府県では、0円にせず、合計を決めない", () => {
    expect(purchaseAmounts(product(regional), 1, 1)).toEqual({
      subtotal: 1000,
      shipping: null,
      total: null,
      reason: "unavailable",
    });
    expect(purchaseAmounts(product({ kind: "unknown" }), 1, TOKYO)).toEqual({
      subtotal: 1000,
      shipping: null,
      total: null,
      reason: "unavailable",
    });
  });

  it("全国一律の商品は、お届け先を選ばなくても、送料と合計が決まる", () => {
    const flat: PurchaseDelivery = { kind: "flat", amount: 800 };
    expect(purchaseAmounts(product(flat), 2, null)).toEqual({
      subtotal: 2000,
      shipping: 800,
      total: 2800,
      reason: null,
    });
    // 覚えていた都道府県があっても、額は変わらない。
    expect(purchaseAmounts(product(flat), 2, OKINAWA).total).toBe(2800);
  });

  it("送料無料の商品と、店で受け取る商品は、送料を足さない", () => {
    expect(purchaseAmounts(product({ kind: "free" }), 3, null)).toEqual({
      subtotal: 3000,
      shipping: 0,
      total: 3000,
      reason: null,
    });
    expect(purchaseAmounts(product({ kind: "pickup" }), 2, null)).toEqual({
      subtotal: 2000,
      shipping: 0,
      total: 2000,
      reason: null,
    });
  });
});

describe("まとめて買うと送料無料(FR-346)", () => {
  const flat: PurchaseDelivery = { kind: "flat", amount: 800 };

  it("全国一律の商品は、送料無料になる数から、送料を0円にする", () => {
    expect(purchaseAmounts(product(flat, 3), 2, null)).toMatchObject({
      shipping: 800,
      total: 2800,
    });
    expect(purchaseAmounts(product(flat, 3), 3, null)).toEqual({
      subtotal: 3000,
      shipping: 0,
      total: 3000,
      reason: null,
    });
  });

  it("地域別の商品は、送料無料になる数から、お届け先を選ぶ前でも、合計を決める", () => {
    expect(purchaseAmounts(product(regional, 2), 1, null).total).toBeNull();
    expect(purchaseAmounts(product(regional, 2), 1, TOKYO).total).toBe(1940);
    expect(purchaseAmounts(product(regional, 2), 2, null)).toEqual({
      subtotal: 2000,
      shipping: 0,
      total: 2000,
      reason: null,
    });
    expect(purchaseAmounts(product(regional, 2), 2, OKINAWA).total).toBe(2000);
  });

  it("送料を求められない商品は、送料無料になる数に届いても、合計を決めない", () => {
    expect(
      purchaseAmounts(product({ kind: "unknown" }, 2), 2, null).total,
    ).toBeNull();
  });

  it("あと何個で送料無料になるかを返す。届いたあとと、使わない商品は null", () => {
    expect(untilFreeShipping(product(flat, 3), 1)).toBe(2);
    expect(untilFreeShipping(product(flat, 3), 2)).toBe(1);
    expect(untilFreeShipping(product(flat, 3), 3)).toBeNull();
    expect(untilFreeShipping(product(flat), 1)).toBeNull();
    expect(untilFreeShipping(product({ kind: "free" }, 3), 1)).toBeNull();
    expect(untilFreeShipping(product({ kind: "pickup" }, 3), 1)).toBeNull();
  });

  it("選べる数量では届かないときは、あと何個かを示さない(在庫が足りない)", () => {
    expect(untilFreeShipping(product(flat, 3, 2), 1)).toBeNull();
    expect(untilFreeShipping(product(flat, 3, 3), 1)).toBe(2);
  });
});

describe("選べる数量の上限(FR-025、FR-026)", () => {
  it("数量の上限のない商品は、在庫の数まで選べる", () => {
    expect(maxSelectableQuantity({ stock: 20, maxQuantity: null })).toEqual({
      maxSelectable: 20,
      limitedBy: "stock",
    });
  });

  it("数量の上限を入れた商品は、上限と在庫の数の、小さいほうまで選べる", () => {
    expect(maxSelectableQuantity({ stock: 5, maxQuantity: 3 })).toEqual({
      maxSelectable: 3,
      limitedBy: "cap",
    });
    expect(maxSelectableQuantity({ stock: 3, maxQuantity: 3 })).toEqual({
      maxSelectable: 3,
      limitedBy: "cap",
    });
    expect(maxSelectableQuantity({ stock: 2, maxQuantity: 3 })).toEqual({
      maxSelectable: 2,
      limitedBy: "stock",
    });
  });

  it("在庫が多くても、1回の注文の上限までにする", () => {
    expect(ORDER_QUANTITY_MAX).toBe(99);
    expect(maxSelectableQuantity({ stock: 99, maxQuantity: null })).toEqual({
      maxSelectable: 99,
      limitedBy: "stock",
    });
    expect(maxSelectableQuantity({ stock: 100, maxQuantity: null })).toEqual({
      maxSelectable: 99,
      limitedBy: "ceiling",
    });
    expect(maxSelectableQuantity({ stock: 500, maxQuantity: 99 })).toEqual({
      maxSelectable: 99,
      limitedBy: "cap",
    });
  });

  it("1より小さくはしない", () => {
    expect(maxSelectableQuantity({ stock: 0, maxQuantity: null })).toEqual({
      maxSelectable: 1,
      limitedBy: "stock",
    });
    expect(maxSelectableQuantity({ stock: null, maxQuantity: 4 })).toEqual({
      maxSelectable: 1,
      limitedBy: "stock",
    });
  });
});
