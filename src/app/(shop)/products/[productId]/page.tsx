import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import {
  legalNoticePath,
  producerPagePath,
} from "@/app/(shop)/producers/[producerId]/paths";
import { requireEnv } from "@/lib/env";
import { PREFECTURES } from "@/lib/japanese-address";
import {
  getPublicProducerPage,
  getShopClosures,
  listPublicProducerSellers,
  producerPhotoUrl,
} from "@/modules/producer";
import {
  getPublicProduct,
  getShippingRateTable,
  listPublicProducts,
  productPhotoUrl,
  summarizeShippingFee,
} from "@/modules/product";

import { shopClosureTexts } from "../../shop-closure-text";
import { productPagePath, productReportPath } from "../paths";
import { shippingOriginOf, toProductCards } from "../product-cards";
import { ProductPageView } from "./product-page-view";
import { purchaseDeliveryOf } from "./purchase-delivery";

// 商品ページ(SCR-009)。だれでも開ける(FR-031)。下書き、森びとが非公開にした商品、役割が外れた森びとの商品は、見つからないと示す
// (FR-163、FR-311、FR-325)。販売停止中と在庫切れの商品ページは開けるままにし、同じ森びとの今買える商品を下に並べる(議事録_2026_1221)。
// ページは、求めのたびにサーバーで作る(OPS-001)。「シェアする」(FR-308)と、SNS で共有したときの題名と画像(FR-310)を付ける。

// 販売停止中と在庫切れの商品ページの下に並べる、同じ森びとの今買える商品の数。
const MORE_PRODUCTS_COUNT = 4;

export async function generateMetadata({
  params,
}: PageProps<"/products/[productId]">): Promise<Metadata> {
  const { productId } = await params;
  const product = await getPublicProduct(productId);
  if (!product) {
    return { title: "商品" };
  }
  return {
    title: product.name,
    openGraph: {
      type: "website",
      title: product.name,
      url: new URL(productPagePath(productId), requireEnv("SITE_URL")),
      description: shareDescription(product.description),
      images: [productPhotoUrl(product.photoPath)],
    },
  };
}

export default function ProductPage({
  params,
}: PageProps<"/products/[productId]">) {
  return (
    <Suspense>
      <Product params={params} />
    </Suspense>
  );
}

async function Product({
  params,
}: Pick<PageProps<"/products/[productId]">, "params">) {
  const { productId } = await params;
  const product = await getPublicProduct(productId);
  if (!product) {
    notFound();
  }
  const [sellers, page, closures, rateTable, more] = await Promise.all([
    listPublicProducerSellers([product.producerId]),
    // ページを公開していない森びとでは、null になる(売っているものと紹介文を示さない)。
    getPublicProducerPage(product.producerId),
    product.fulfillmentMethod === "pickup"
      ? getShopClosures(product.producerId)
      : null,
    product.shippingFeeType === "regional" ? getShippingRateTable() : null,
    product.state === "available"
      ? null
      : listPublicProducts({
          producerId: product.producerId,
          onlyAvailable: true,
          excludeProductId: product.productId,
          limit: MORE_PRODUCTS_COUNT,
        }),
  ]);
  const seller = sellers.get(product.producerId);
  const origin = shippingOriginOf(seller);
  const rateContent = rateTable?.content ?? {
    rates: [],
    intraPrefectureRates: [],
    coolFees: [],
  };
  const shipping = summarizeShippingFee(product, origin, rateContent);
  return (
    <ProductPageView
      product={product}
      photoUrls={product.photoPaths.map(productPhotoUrl)}
      shipping={shipping}
      purchase={
        product.state === "available"
          ? purchaseDeliveryOf(shipping, product, origin, rateContent)
          : null
      }
      shippingFrom={
        product.fulfillmentMethod === "shipping" && origin
          ? (PREFECTURES[origin.prefectureCode - 1] ?? null)
          : null
      }
      seller={{
        name: seller?.name ?? null,
        photoUrl: seller?.profilePhotoPath
          ? producerPhotoUrl(seller.profilePhotoPath)
          : null,
        shopAddress: seller?.shopAddress ?? null,
        offerings: page?.offerings ?? null,
        introduction: page?.introduction ?? null,
        pagePath: producerPagePath(product.producerId),
        legalNoticePath: legalNoticePath(product.producerId),
      }}
      closures={closures && shopClosureTexts(closures)}
      pageUrl={new URL(
        productPagePath(productId),
        requireEnv("SITE_URL"),
      ).toString()}
      shippingRatesPath="/shipping-rates"
      reportPath={productReportPath(product.productId)}
      moreProducts={more ? await toProductCards(more.products) : []}
    />
  );
}

// 共有したときの説明の文。説明の最初の100文字にする(長い文は、SNS の側で切られるため)。
function shareDescription(description: string): string {
  const oneLine = description.replace(/\s+/g, " ").trim();
  const chars = Array.from(oneLine);
  return chars.length > 100 ? `${chars.slice(0, 100).join("")}…` : oneLine;
}
