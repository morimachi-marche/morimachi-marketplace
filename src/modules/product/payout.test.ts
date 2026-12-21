import { describe, expect, it } from "vitest";

import { CARD_FEE_WITH_TAX_PERCENT, estimatePayout } from "./payout";

describe("森びとが受け取る額の見込み(FR-320)", () => {
  it("消費税を足した決済手数料の率は 3.96% で、利用規約(販売者向け)に示す値になる", () => {
    expect(CARD_FEE_WITH_TAX_PERCENT).toBe(3.96);
  });

  it("決済手数料は、価格と送料の総額の 3.6% に消費税を足した額を四捨五入し、アプリケーション手数料は、価格だけに率をかけて切り捨てる", () => {
    expect(
      estimatePayout({
        price: 1000,
        shippingFee: 500,
        applicationFeePercent: 15,
      }),
    ).toEqual({
      price: 1000,
      shippingFee: 500,
      // 1500 × 3.6% = 54、消費税を足して 59.4
      paymentFee: 59,
      applicationFee: 150,
      payout: 1500 - 59 - 150,
    });
  });

  it("円未満がちょうど半分の決済手数料は、切り上げる", () => {
    // 1250 × 3.96% = 49.5
    expect(
      estimatePayout({ price: 1250, shippingFee: 0, applicationFeePercent: 0 })
        .paymentFee,
    ).toBe(50);
  });

  it("小数のある率のアプリケーション手数料は、円未満を切り捨てる", () => {
    // 999 × 12.5% = 124.875
    expect(
      estimatePayout({
        price: 999,
        shippingFee: 0,
        applicationFeePercent: 12.5,
      }).applicationFee,
    ).toBe(124);
  });

  it("小数のかけ算の誤差で、円の境目の額を切り捨てすぎない", () => {
    // 10000 × 14.35% = 1435 は、小数で計算すると 1434.99… になる
    expect(
      estimatePayout({
        price: 10000,
        shippingFee: 0,
        applicationFeePercent: 14.35,
      }).applicationFee,
    ).toBe(1435);
  });
});
