import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { CopyUrlButton, ShareButton } from "@/components/share-button";
import { TextLink } from "@/components/text-link";
import { requireEnv } from "@/lib/env";
import { requireProducer } from "@/lib/current-producer";
import { getOwnProduct } from "@/modules/product";

import { ProducerNav } from "../../../producer-nav";
import {
  PRODUCT_NEW_PATH,
  productEditPath,
  productPagePath,
  productPublishedPath,
} from "../../state";

export const metadata: Metadata = {
  title: "商品を公開しました",
};

// 商品を公開した直後の画面(SCR-038)。「シェアする」と URL のコピー、Instagram での貼り方を示す(FR-309)。
// 森びとが、公開したその場で、自分の SNS で知らせられるようにするためである。
// 公開していない商品(下書き)では、商品を直す画面に戻す。
export default function ProductPublishedPage({
  params,
}: PageProps<"/producer/products/[productId]/published">) {
  return (
    <main className="mx-auto w-full max-w-form-wide flex-1 px-4 py-8">
      {/* ログインの状態と森びとの役割は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <ProductPublished params={params} />
      </Suspense>
    </main>
  );
}

async function ProductPublished({
  params,
}: Pick<PageProps<"/producer/products/[productId]/published">, "params">) {
  const { productId } = await params;
  const { accessToken, producer } = await requireProducer(
    productPublishedPath(productId),
  );
  const product = await getOwnProduct(
    { accessToken, producerId: producer.producerId },
    productId,
  );
  if (!product) {
    notFound();
  }
  if (product.status !== "published") {
    redirect(productEditPath(productId));
  }
  const url = new URL(
    productPagePath(product.productId),
    requireEnv("SITE_URL"),
  ).toString();
  const name = product.name ?? "";
  return (
    <>
      <h1 className="font-heading text-title">商品を公開しました</h1>
      <ProducerNav current={null} />
      <p className="mt-6">
        「{name}」を公開しました。お客さんが、商品ページから注文できます。
      </p>

      <section
        aria-labelledby="share-heading"
        className="mt-8 flex flex-col gap-4"
      >
        <h2 id="share-heading" className="font-heading text-heading">
          SNS で知らせる
        </h2>
        <ShareButton
          url={url}
          text={`${name} | 森町マルシェ`}
          variant="primary"
          fullWidth
        />
        <CopyUrlButton url={url} fullWidth />
        <p className="text-note break-all text-text-muted">{url}</p>
      </section>

      <section
        aria-labelledby="instagram-heading"
        className="mt-8 flex flex-col gap-2"
      >
        <h2 id="instagram-heading" className="font-heading text-heading">
          Instagram での貼り方
        </h2>
        <ol className="list-decimal space-y-1 pl-6">
          <li>上の「URL をコピー」を押します。</li>
          <li>
            ストーリーズに載せるときは、写真を選んだあと、スタンプの「リンク」を選び、コピーした
            URL を貼ります。
          </li>
          <li>
            プロフィールに載せるときは、「プロフィールを編集」の「リンク」に、コピーした
            URL を貼ります。
          </li>
        </ol>
      </section>

      <div className="mt-10 flex flex-col gap-2">
        <TextLink
          href={productEditPath(product.productId)}
          className="inline-flex min-h-11 items-center"
        >
          この商品を編集する
        </TextLink>
        <TextLink
          href={PRODUCT_NEW_PATH}
          className="inline-flex min-h-11 items-center"
        >
          続けて、商品を登録する
        </TextLink>
      </div>
    </>
  );
}
