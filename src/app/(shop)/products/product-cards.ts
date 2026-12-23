import "server-only";

import {
  listPublicProducerSellers,
  producerPhotoUrl,
  type PublicProducerSeller,
} from "@/modules/producer";
import {
  getShippingRateTable,
  productPhotoUrl,
  type PublicProductState,
  type PublicProductSummary,
  type ShippingFeeSummary,
  type ShippingOrigin,
  summarizeShippingFee,
} from "@/modules/product";

// 商品のカード(商品の一覧、森びとのページ、トップページ、商品ページの下)に示す値を、商品の読み取りの結果から作る。
// 森びとの名前と発送元は、森びとのモジュールの読み取りで読み、送料は、商品と送料のモジュールの処理で求める(SYS-043)。

// 在庫がこの数以下の、今買える商品に、「残り」の札を示す。
export const LOW_STOCK_MAX = 5;

export type ProductCardData = {
  productId: string;
  name: string;
  price: number;
  photoUrl: string;
  state: PublicProductState;
  // 「残り」の札に示す在庫。示さないときは null。
  lowStock: { count: number; unitLabel: string } | null;
  shipping: ShippingFeeSummary;
  // 森びとの名前と、丸い写真。森びとのページの中など、森びとを示さない並びでは、渡したあとで使わない。
  sellerName: string | null;
  sellerPhotoUrl: string | null;
};

// 森びとの発送元。発送元の都道府県がまだない森びとは null(地域別の送料を求められない)。
export function shippingOriginOf(
  seller: PublicProducerSeller | undefined,
): ShippingOrigin | null {
  return seller?.shippingPrefectureCode
    ? {
        prefectureCode: seller.shippingPrefectureCode,
        yamatoCreditContract: seller.yamatoCreditContract,
      }
    : null;
}

export async function toProductCards(
  products: readonly PublicProductSummary[],
): Promise<ProductCardData[]> {
  if (products.length === 0) {
    return [];
  }
  const needsRateTable = products.some(
    (product) => product.shippingFeeType === "regional",
  );
  const [sellers, rateTable] = await Promise.all([
    listPublicProducerSellers(products.map((product) => product.producerId)),
    // 運賃表は、地域別の商品があるときだけ読む。
    needsRateTable ? getShippingRateTable() : null,
  ]);
  const emptyContent = { rates: [], intraPrefectureRates: [], coolFees: [] };
  return products.map((product) => {
    const seller = sellers.get(product.producerId);
    return {
      productId: product.productId,
      name: product.name,
      price: product.price,
      photoUrl: productPhotoUrl(product.photoPath),
      state: product.state,
      lowStock:
        product.state === "available" &&
        product.stock !== null &&
        product.stock <= LOW_STOCK_MAX
          ? { count: product.stock, unitLabel: product.unitLabel }
          : null,
      shipping: summarizeShippingFee(
        product,
        shippingOriginOf(seller),
        rateTable?.content ?? emptyContent,
      ),
      sellerName: seller?.name ?? null,
      sellerPhotoUrl: seller?.profilePhotoPath
        ? producerPhotoUrl(seller.profilePhotoPath)
        : null,
    };
  });
}
