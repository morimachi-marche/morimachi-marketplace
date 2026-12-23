import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { parseShippingRateCsv } from "./shipping-rate-csv";
import {
  regionalShippingFee,
  regionalShippingFeeRange,
  summarizeShippingFee,
} from "./shipping-fee";

// 送料を求める処理を、最初の運賃表(supabase/data/initial-shipping-rates.csv。ヤマト運輸の運賃一覧表の現金の額)の値で確かめる。
// 期待の額は、CSV の行から手で読んだ値である。
//   中部,60: 同一都道府県内 790、北海道 1610、関東 940、中部 940、沖縄 1460
//   中部,120: 同一都道府県内 1730、関東 2040
//   沖縄,60: 同一都道府県内なし、沖縄 940
//   クール宅急便: 60 は 275、120 は 715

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
const AICHI = 23;
const OKINAWA = 47;

// 静岡県の森びと。掛売り契約は、あり(true)、なし(false)、まだ答えていない(null)。
const shizuoka = (yamatoCreditContract: boolean | null) => ({
  prefectureCode: SHIZUOKA,
  yamatoCreditContract,
});
const size60 = { size: 60, cool: false };

describe("地域別の送料(FR-285)", () => {
  it("発送元の地域、送り先の地域、サイズの運賃になる", () => {
    expect(regionalShippingFee(content, size60, shizuoka(null), TOKYO)).toBe(
      940,
    );
    expect(regionalShippingFee(content, size60, shizuoka(null), HOKKAIDO)).toBe(
      1610,
    );
    expect(regionalShippingFee(content, size60, shizuoka(null), OKINAWA)).toBe(
      1460,
    );
    expect(
      regionalShippingFee(
        content,
        { size: 120, cool: false },
        shizuoka(null),
        TOKYO,
      ),
    ).toBe(2040);
  });

  it("発送元と送り先を入れ替えると、発送元の地域の行の額になる", () => {
    // 北海道,60 の中部は 1610、沖縄,60 の沖縄は 940。
    expect(
      regionalShippingFee(
        content,
        size60,
        { prefectureCode: HOKKAIDO, yamatoCreditContract: null },
        SHIZUOKA,
      ),
    ).toBe(1610);
    expect(
      regionalShippingFee(
        content,
        size60,
        { prefectureCode: OKINAWA, yamatoCreditContract: null },
        OKINAWA,
      ),
    ).toBe(940);
  });

  it("クール宅急便の商品は、そのサイズのクール宅急便の料金を足す", () => {
    expect(
      regionalShippingFee(
        content,
        { size: 60, cool: true },
        shizuoka(null),
        TOKYO,
      ),
    ).toBe(940 + 275);
    expect(
      regionalShippingFee(
        content,
        { size: 120, cool: true },
        shizuoka(null),
        TOKYO,
      ),
    ).toBe(2040 + 715);
  });

  it("掛売り契約のない森びとの商品で、送り先が発送元と同じ都道府県のときは、同一都道府県内運賃になる", () => {
    expect(
      regionalShippingFee(content, size60, shizuoka(false), SHIZUOKA),
    ).toBe(790);
    expect(
      regionalShippingFee(
        content,
        { size: 120, cool: true },
        shizuoka(false),
        SHIZUOKA,
      ),
    ).toBe(1730 + 715);
  });

  it("掛売り契約のある森びとと、まだ答えていない森びとの商品は、同じ都道府県でも通常の運賃になる", () => {
    expect(regionalShippingFee(content, size60, shizuoka(true), SHIZUOKA)).toBe(
      940,
    );
    expect(regionalShippingFee(content, size60, shizuoka(null), SHIZUOKA)).toBe(
      940,
    );
  });

  it("同じ地域でも、都道府県が違えば、同一都道府県内運賃にしない", () => {
    expect(regionalShippingFee(content, size60, shizuoka(false), AICHI)).toBe(
      940,
    );
  });

  it("同一都道府県内運賃がない発送元の地域では、通常の運賃になる", () => {
    expect(
      regionalShippingFee(
        content,
        size60,
        { prefectureCode: OKINAWA, yamatoCreditContract: false },
        OKINAWA,
      ),
    ).toBe(940);
  });

  it("求められないときは、0円にせず null を返す", () => {
    // 運賃表にないサイズ。
    expect(
      regionalShippingFee(
        content,
        { size: 70, cool: false },
        shizuoka(null),
        TOKYO,
      ),
    ).toBeNull();
    // クール宅急便で扱わないサイズ。
    expect(
      regionalShippingFee(
        content,
        { size: 140, cool: true },
        shizuoka(null),
        TOKYO,
      ),
    ).toBeNull();
    // 範囲の外の都道府県。
    for (const code of [0, 48, 1.5, Number.NaN]) {
      expect(
        regionalShippingFee(content, size60, shizuoka(null), code),
      ).toBeNull();
      expect(
        regionalShippingFee(
          content,
          size60,
          { prefectureCode: code, yamatoCreditContract: null },
          TOKYO,
        ),
      ).toBeNull();
    }
    // 額が欠けた運賃表。
    const empty = { rates: [], intraPrefectureRates: [], coolFees: [] };
    expect(
      regionalShippingFee(empty, size60, shizuoka(false), SHIZUOKA),
    ).toBeNull();
    expect(
      regionalShippingFee(
        { ...content, coolFees: [] },
        { size: 60, cool: true },
        shizuoka(null),
        TOKYO,
      ),
    ).toBeNull();
  });
});

describe("地域別の送料の幅(FR-287)", () => {
  it("いちばん安い額といちばん高い額を返す", () => {
    // 中部,60 の行は、940(関東、信越、北陸、中部、関西)から 1610(北海道)。
    expect(regionalShippingFeeRange(content, size60, shizuoka(null))).toEqual({
      min: 940,
      max: 1610,
    });
  });

  it("掛売り契約のない森びとの商品は、同一都道府県内運賃が、いちばん安い額になる", () => {
    expect(regionalShippingFeeRange(content, size60, shizuoka(false))).toEqual({
      min: 790,
      max: 1610,
    });
  });

  it("クール宅急便の商品は、どちらの額にも、クール宅急便の料金が入る", () => {
    expect(
      regionalShippingFeeRange(
        content,
        { size: 60, cool: true },
        shizuoka(null),
      ),
    ).toEqual({ min: 940 + 275, max: 1610 + 275 });
  });

  it("どれかの送り先で求められないときは、null を返す", () => {
    const broken = structuredClone(content);
    // 中部(7番目の地域)から沖縄(12番目の地域)への、60サイズの額を欠けさせる。
    broken.rates[6][0][11] = 0;
    expect(regionalShippingFeeRange(broken, size60, shizuoka(null))).toBeNull();
    expect(
      regionalShippingFeeRange(
        content,
        { size: 70, cool: false },
        shizuoka(null),
      ),
    ).toBeNull();
  });
});

describe("送り先を選ぶ前に示す送料(FR-287)", () => {
  const product = {
    fulfillmentMethod: "shipping",
    shippingFeeType: null,
    flatShippingFee: null,
    regionalSize: null,
    regionalCool: null,
  };

  it("店で受け取る商品は、送料がない", () => {
    expect(
      summarizeShippingFee(
        { ...product, fulfillmentMethod: "pickup" },
        null,
        content,
      ),
    ).toEqual({ kind: "pickup" });
  });

  it("送料無料と全国一律は、発送元の都道府県を使わない", () => {
    expect(
      summarizeShippingFee(
        { ...product, shippingFeeType: "free" },
        null,
        content,
      ),
    ).toEqual({ kind: "free" });
    expect(
      summarizeShippingFee(
        { ...product, shippingFeeType: "flat", flatShippingFee: 800 },
        null,
        content,
      ),
    ).toEqual({ kind: "flat", amount: 800 });
  });

  it("地域別は、額の幅を返す", () => {
    expect(
      summarizeShippingFee(
        {
          ...product,
          shippingFeeType: "regional",
          regionalSize: 60,
          regionalCool: false,
        },
        shizuoka(false),
        content,
      ),
    ).toEqual({ kind: "regional", min: 790, max: 1610 });
  });

  it("値がそろっていないときは、求められないと返す", () => {
    const regional = {
      ...product,
      shippingFeeType: "regional",
      regionalSize: 60,
      regionalCool: false,
    };
    for (const [value, origin] of [
      [{ ...product, fulfillmentMethod: null }, shizuoka(null)],
      [product, shizuoka(null)],
      [{ ...product, shippingFeeType: "flat" }, shizuoka(null)],
      [regional, null],
      [{ ...regional, regionalSize: null }, shizuoka(null)],
      [{ ...regional, regionalCool: null }, shizuoka(null)],
      [{ ...regional, regionalSize: 70 }, shizuoka(null)],
    ] as const) {
      expect(summarizeShippingFee(value, origin, content)).toEqual({
        kind: "unknown",
      });
    }
  });
});
