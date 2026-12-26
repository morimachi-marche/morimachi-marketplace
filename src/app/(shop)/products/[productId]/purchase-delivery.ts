import { PREFECTURES } from "@/lib/japanese-address";
import {
  regionalShippingFee,
  type ShippingFeeSummary,
  type ShippingOrigin,
  type ShippingRateTableContent,
} from "@/modules/product";

import type { PurchaseDelivery } from "./purchase-amounts";

// お届け先と数量を選ぶ枠(FR-032)に渡す送料を作る。地域別の商品では、47の都道府県のそれぞれの額を、サーバーで求めて渡す
// (額を求める処理は、商品と送料のモジュールの1か所だけに置く。SYS-019)。求められない都道府県は null のまま渡し、0円にしない。
export function purchaseDeliveryOf(
  shipping: ShippingFeeSummary,
  product: { regionalSize: number | null; regionalCool: boolean | null },
  origin: ShippingOrigin | null,
  content: ShippingRateTableContent,
): PurchaseDelivery {
  if (shipping.kind !== "regional") {
    return shipping;
  }
  if (
    product.regionalSize === null ||
    product.regionalCool === null ||
    origin === null
  ) {
    return { kind: "unknown" };
  }
  const parcel = { size: product.regionalSize, cool: product.regionalCool };
  return {
    ...shipping,
    fees: PREFECTURES.map((_, index) =>
      regionalShippingFee(content, parcel, origin, index + 1),
    ),
  };
}
