import type { Metadata } from "next";
import { Suspense } from "react";

import {
  legalNoticePath,
  producerPagePath,
} from "@/app/(shop)/producers/[producerId]/paths";
import { productPagePath } from "@/app/(shop)/products/paths";
import { shippingOriginOf } from "@/app/(shop)/products/product-cards";
import { ProductPageView } from "@/app/(shop)/products/[productId]/product-page-view";
import { shopClosureTexts } from "@/app/(shop)/shop-closure-text";
import { purchaseDeliveryOf } from "@/app/(shop)/products/[productId]/purchase-delivery";
import { Notice } from "@/components/notice";
import { BackLink } from "@/components/text-link";
import { requireEnv } from "@/lib/env";
import { PREFECTURES } from "@/lib/japanese-address";
import {
  getPublicProducerPage,
  getShopClosures,
  listPublicProducerSellers,
  producerPhotoUrl,
} from "@/modules/producer";
import {
  getShippingRateTable,
  productPhotoUrl,
  summarizeShippingFee,
} from "@/modules/product";

import { adminProductPath } from "../../state";
import { readAdminProductTarget, TargetNotFound } from "../target";

export const metadata: Metadata = {
  title: "商品の内容",
  robots: { index: false, follow: false },
};

// 管理者が、商品の内容を、お客さんと同じ表示で確かめるページ(SCR-049 から開く。FR-177、FR-183)。
// 公開停止の商品は、お客さんの商品ページ(SCR-009)を開けない。公開停止の理由になった内容と、森びとが修正した内容を、
// 管理者が確かめてから、公開停止にし、公開停止を解除するために要る。開いただけでは、何も変えない。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。
export default function AdminProductPreviewPage({
  params,
}: PageProps<"/admin/products/[productId]/preview">) {
  return (
    // セッションは、リクエストのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components)
    <Suspense>
      <Preview params={params} />
    </Suspense>
  );
}

async function Preview({
  params,
}: Pick<PageProps<"/admin/products/[productId]/preview">, "params">) {
  const { productId } = await params;
  const target = await readAdminProductTarget(productId);
  if (!target) {
    return (
      <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
        <h1 className="font-heading text-title">商品の内容</h1>
        <TargetNotFound />
      </main>
    );
  }
  const { detail } = target;
  const { product } = target.admin;
  const [sellers, page, closures, rateTable] = await Promise.all([
    listPublicProducerSellers([product.producerId]),
    getPublicProducerPage(product.producerId),
    product.fulfillmentMethod === "pickup"
      ? getShopClosures(product.producerId)
      : null,
    product.shippingFeeType === "regional" ? getShippingRateTable() : null,
  ]);
  const seller = sellers.get(product.producerId);
  const origin = shippingOriginOf(seller);
  const rateContent = rateTable?.content ?? {
    rates: [],
    intraPrefectureRates: [],
    coolFees: [],
  };
  const shipping = summarizeShippingFee(product, origin, rateContent);
  const state = detail.hiddenAt
    ? "この商品は、公開停止です。お客さんには表示されていません。"
    : detail.producerRemoved
      ? "この森びとは、役割が外れています。お客さんは、この商品を開けません。"
      : detail.status === "archived"
        ? "この商品は、森びとが非公開にしています。お客さんには表示されていません。"
        : "この商品は、公開中です。お客さんに、このとおりに見えています。";

  return (
    <>
      <div className="mx-auto w-full max-w-content px-4 pt-6 pb-4 pc:px-8 pc:pb-0">
        <Notice
          kind="info"
          title="管理者が内容を確かめるための表示です"
          role="note"
        >
          <p>{state}</p>
          <p className="mt-2">
            <BackLink href={adminProductPath(detail.productId)}>
              商品の詳細に戻る
            </BackLink>
          </p>
        </Notice>
      </div>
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
          productPagePath(product.productId),
          requireEnv("SITE_URL"),
        ).toString()}
        shippingRatesPath="/shipping-rates"
        moreProducts={[]}
        showShare={false}
      />
    </>
  );
}
