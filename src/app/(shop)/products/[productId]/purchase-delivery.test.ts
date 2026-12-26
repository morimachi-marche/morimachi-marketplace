import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import { PREFECTURES } from "@/lib/japanese-address";
import { parseShippingRateCsv } from "@/modules/product/shipping-rate-csv";
import {
  regionalShippingFee,
  summarizeShippingFee,
} from "@/modules/product/shipping-fee";

// 商品と送料のモジュールの入口(@/modules/product)は、サーバーだけで読める。ここでは、送料を求める本物の処理だけを、入口の代わりに渡す。
vi.mock(
  "@/modules/product",
  async () => await import("@/modules/product/shipping-fee"),
);

import { purchaseAmounts } from "./purchase-amounts";
import { purchaseDeliveryOf } from "./purchase-delivery";

// 商品ページの枠に渡す送料(purchaseDeliveryOf)と、そこから決まる合計(purchaseAmounts)を、
// 最初の運賃表(supabase/data/initial-shipping-rates.csv)の額で確かめる(FR-032、FR-285)。
// 手で読んだ額(静岡県から、60サイズ、掛売り契約なし): 東京都 940、北海道 1610、沖縄県 1460。

const parsed = parseShippingRateCsv(
  readFileSync("supabase/data/initial-shipping-rates.csv", "utf-8"),
);
if (parsed.status !== "valid") {
  throw new Error(parsed.errors.join("\n"));
}
const content = parsed.content;

const HOKKAIDO = 1;
const TOKYO = 13;
const SHIZUOKA = 22;
const OKINAWA = 47;
const origin = { prefectureCode: SHIZUOKA, yamatoCreditContract: false };

const regionalProduct = (size: number, cool: boolean) => ({
  fulfillmentMethod: "shipping" as const,
  shippingFeeType: "regional" as const,
  flatShippingFee: null,
  regionalSize: size,
  regionalCool: cool,
});

function deliveryOf(product: ReturnType<typeof regionalProduct>) {
  return purchaseDeliveryOf(
    summarizeShippingFee(product, origin, content),
    product,
    origin,
    content,
  );
}

describe("商品ページの枠に渡す送料(FR-032、FR-285)", () => {
  it("地域別の商品は、47の都道府県のそれぞれの額を渡す", () => {
    const delivery = deliveryOf(regionalProduct(60, false));
    if (delivery.kind !== "regional") {
      throw new Error("地域別の送料になっていない");
    }
    expect(delivery.fees).toHaveLength(PREFECTURES.length);
    expect(delivery.fees[TOKYO - 1]).toBe(940);
    expect(delivery.fees[HOKKAIDO - 1]).toBe(1610);
    expect(delivery.fees[OKINAWA - 1]).toBe(1460);
    // 選ぶ前に示す額の幅は、渡した額の、いちばん安い額といちばん高い額である。
    const fees = delivery.fees.filter((fee) => fee !== null);
    expect(fees).toHaveLength(PREFECTURES.length);
    expect(delivery.min).toBe(Math.min(...fees));
    expect(delivery.max).toBe(Math.max(...fees));
  });

  it("すべての大きさ、クール宅急便の有無、都道府県、送料無料になる数、数量で、合計は、価格と数量の積に、送料(送料無料になる数からは0円)を足した額になる", () => {
    const price = 1234;
    let checked = 0;
    for (const size of [60, 80, 100, 120]) {
      for (const cool of [false, true]) {
        const product = regionalProduct(size, cool);
        const delivery = deliveryOf(product);
        for (let code = 1; code <= PREFECTURES.length; code += 1) {
          const fee = regionalShippingFee(
            content,
            { size, cool },
            origin,
            code,
          );
          expect(fee).not.toBeNull();
          // 送料無料になる数: 使わない(null)と、2から5。
          for (const freeShippingFrom of [null, 2, 3, 4, 5]) {
            for (let quantity = 1; quantity <= 5; quantity += 1) {
              const amounts = purchaseAmounts(
                {
                  price,
                  unitLabel: "箱",
                  maxSelectable: 5,
                  limitedBy: "stock",
                  freeShippingFrom,
                  delivery,
                },
                quantity,
                code,
              );
              const free =
                freeShippingFrom !== null && quantity >= freeShippingFrom;
              const shipping = free ? 0 : (fee ?? 0);
              expect(amounts.shipping).toBe(shipping);
              expect(amounts.total).toBe(price * quantity + shipping);
              checked += 1;
            }
          }
        }
      }
    }
    expect(checked).toBe(4 * 2 * 47 * 5 * 5);
  });

  it("発送元の都道府県が分からないときは、額を渡さず、合計を決めない", () => {
    const product = regionalProduct(60, false);
    const delivery = purchaseDeliveryOf(
      summarizeShippingFee(product, origin, content),
      product,
      null,
      content,
    );
    expect(delivery).toEqual({ kind: "unknown" });
    expect(
      purchaseAmounts(
        {
          price: 1000,
          unitLabel: "箱",
          maxSelectable: 3,
          limitedBy: "stock",
          freeShippingFrom: null,
          delivery,
        },
        1,
        TOKYO,
      ).total,
    ).toBeNull();
  });

  it("送料無料、全国一律、店で受け取る商品は、求めた送料を、そのまま渡す", () => {
    const flat = { kind: "flat", amount: 800 } as const;
    expect(
      purchaseDeliveryOf(
        flat,
        { regionalSize: null, regionalCool: null },
        origin,
        content,
      ),
    ).toBe(flat);
    const pickup = { kind: "pickup" } as const;
    expect(
      purchaseDeliveryOf(
        pickup,
        { regionalSize: null, regionalCool: null },
        null,
        content,
      ),
    ).toBe(pickup);
  });
});
