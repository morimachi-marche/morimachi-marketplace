import { PREFECTURES } from "@/lib/japanese-address";

import {
  COOL_SIZES,
  SHIPPING_SIZES,
  type ShippingRateTableContent,
} from "./shipping-rate-csv";
import { shippingRegionOfPrefecture } from "./shipping-regions";

// 送料を求める(FR-285、FR-287)。お金の額の計算のため、この1か所だけに置き、商品の一覧、商品ページ、購入手続きが、同じ処理を使う(SYS-019)。
// 額は、税込みの円である。データベースなど、サーバーだけのものを読み込まない(運賃表の中身は、呼ぶ側が渡す)。
//
// 地域別の送料(FR-285):
// - 運賃表の、発送元の都道府県が入る地域、送り先の都道府県が入る地域、商品のサイズの運賃。
// - クール宅急便の商品では、そのサイズのクール宅急便の料金を足す。
// - 送り先が発送元と同じ都道府県で、森びとがヤマト運輸と掛売り契約を結んでいないと答えていて(FR-286)、運賃表に、その発送元の地域の
//   同一都道府県内運賃があるときは、通常の運賃の代わりに、同一都道府県内運賃を使う。
//   掛売り契約があるとき、まだ答えていないとき(null)は、通常の運賃を使う。

// 地域別の商品の、荷物のサイズと、クール宅急便か(FR-024)。
export type RegionalParcel = {
  size: number;
  cool: boolean;
};

// 森びとの発送元の都道府県(JIS X 0401 の1から47。FR-028)と、ヤマト運輸と掛売り契約を結んでいるか(FR-286)。
export type ShippingOrigin = {
  prefectureCode: number;
  yamatoCreditContract: boolean | null;
};

// 地域別の送料を求める。求められないとき(運賃表にないサイズ、範囲の外の都道府県、クール宅急便で扱わないサイズ、運賃表に額がない)は、
// null を返す。呼ぶ側は、null のときに、送料を0円として扱ってはならない。
export function regionalShippingFee(
  content: ShippingRateTableContent,
  parcel: RegionalParcel,
  origin: ShippingOrigin,
  destinationPrefectureCode: number,
): number | null {
  const sizeIndex = (SHIPPING_SIZES as readonly number[]).indexOf(parcel.size);
  const fromRegion = shippingRegionOfPrefecture(origin.prefectureCode);
  const toRegion = shippingRegionOfPrefecture(destinationPrefectureCode);
  if (sizeIndex < 0 || fromRegion === null || toRegion === null) {
    return null;
  }
  let coolFee = 0;
  if (parcel.cool) {
    const fee =
      content.coolFees[(COOL_SIZES as readonly number[]).indexOf(parcel.size)];
    if (!isAmount(fee)) {
      return null;
    }
    coolFee = fee;
  }
  const intra =
    destinationPrefectureCode === origin.prefectureCode &&
    origin.yamatoCreditContract === false
      ? content.intraPrefectureRates[fromRegion - 1]?.[sizeIndex]
      : undefined;
  const base = isAmount(intra)
    ? intra
    : content.rates[fromRegion - 1]?.[sizeIndex]?.[toRegion - 1];
  return isAmount(base) ? base + coolFee : null;
}

// 地域別の送料の、いちばん安い額といちばん高い額(FR-287)。47の都道府県のそれぞれを送り先にして求める。
// どれかの送り先で求められないときは、null を返す(欠けた運賃表で、誤った幅を示さないため)。
export function regionalShippingFeeRange(
  content: ShippingRateTableContent,
  parcel: RegionalParcel,
  origin: ShippingOrigin,
): { min: number; max: number } | null {
  const fees: number[] = [];
  for (let code = 1; code <= PREFECTURES.length; code += 1) {
    const fee = regionalShippingFee(content, parcel, origin, code);
    if (fee === null) {
      return null;
    }
    fees.push(fee);
  }
  return { min: Math.min(...fees), max: Math.max(...fees) };
}

// 送り先を選ぶ前に示す送料(FR-287)。
// pickup: 店で受け取る商品(送料がない)。free: 送料無料。flat: 全国一律の額。regional: 地域別の額の幅。
// unknown: 求められない(商品の値がそろっていない、森びとの発送元の都道府県がない、運賃表に額がない)。
export type ShippingFeeSummary =
  | { kind: "pickup" }
  | { kind: "free" }
  | { kind: "flat"; amount: number }
  | { kind: "regional"; min: number; max: number }
  | { kind: "unknown" };

// 送料を決める、商品の値。
export type ShippingFeeProduct = {
  fulfillmentMethod: string | null;
  shippingFeeType: string | null;
  flatShippingFee: number | null;
  regionalSize: number | null;
  regionalCool: boolean | null;
};

export function summarizeShippingFee(
  product: ShippingFeeProduct,
  origin: ShippingOrigin | null,
  content: ShippingRateTableContent,
): ShippingFeeSummary {
  if (product.fulfillmentMethod === "pickup") {
    return { kind: "pickup" };
  }
  if (product.fulfillmentMethod !== "shipping") {
    return { kind: "unknown" };
  }
  if (product.shippingFeeType === "free") {
    return { kind: "free" };
  }
  if (product.shippingFeeType === "flat") {
    return isAmount(product.flatShippingFee)
      ? { kind: "flat", amount: product.flatShippingFee }
      : { kind: "unknown" };
  }
  if (
    product.shippingFeeType === "regional" &&
    product.regionalSize !== null &&
    product.regionalCool !== null &&
    origin !== null
  ) {
    const range = regionalShippingFeeRange(
      content,
      { size: product.regionalSize, cool: product.regionalCool },
      origin,
    );
    return range ? { kind: "regional", ...range } : { kind: "unknown" };
  }
  return { kind: "unknown" };
}

function isAmount(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}
