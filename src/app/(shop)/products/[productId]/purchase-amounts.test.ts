import { describe, expect, it } from "vitest";

import {
  maxSelectableQuantity,
  purchaseAmounts,
  type PurchaseDelivery,
} from "./purchase-amounts";

// 商品ページで、お届け先と数量から決まる、商品の額、送料、合計(FR-032)を確かめる。
// 地域別の送料の額そのものは、src/modules/product/shipping-fee.test.ts で確かめる。
// 運賃表の本物の額を使う確かめは、purchase-delivery.test.ts にある。

const TOKYO = 13;
const OKINAWA = 47;

const product = (delivery: PurchaseDelivery) => ({
  price: 1000,
  unitLabel: "箱",
  maxSelectable: 3,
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

describe("選べる数量の上限(FR-025、FR-026)", () => {
  it("在庫の数と、1回の注文で買える数の、小さいほうにする", () => {
    expect(maxSelectableQuantity({ stock: 5, maxQuantity: 3 })).toBe(3);
    expect(maxSelectableQuantity({ stock: 2, maxQuantity: 3 })).toBe(2);
    expect(maxSelectableQuantity({ stock: 3, maxQuantity: 3 })).toBe(3);
  });

  it("在庫の数を示さない商品は、1回の注文で買える数にする。1より小さくはしない", () => {
    expect(maxSelectableQuantity({ stock: null, maxQuantity: 4 })).toBe(4);
    expect(maxSelectableQuantity({ stock: 0, maxQuantity: 4 })).toBe(1);
  });
});
