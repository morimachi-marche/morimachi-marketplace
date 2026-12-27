import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { buttonClass } from "@/components/button";
import { Notice } from "@/components/notice";
import { TextLink } from "@/components/text-link";
import { requireProducer } from "@/lib/current-producer";
import { getOwnProduct, listOwnProductHideReasons } from "@/modules/product";
import { getOwnApplicationFeePercent } from "@/modules/producer";

import { ProducerNav } from "../../producer-nav";
import { copyProductAction, unarchiveProductAction } from "../list-actions";
import {
  productFormLimits,
  productToInput,
  productToPhotos,
} from "../form-values";
import { HiddenProductNotice } from "../hidden-notice";
import { ProductForm } from "../product-form";
import { productEditPath, productListPath, PRODUCT_RESULTS } from "../state";

export const metadata: Metadata = {
  title: "商品を編集する",
};

// 商品の更新(SCR-038)。下書きは、下書きのまま保存するか、公開する。公開中の商品は、出品の条件を満たす値でだけ保存する(FR-312)。
// 保管中の商品は直せない(FR-324)。保管中であることと、保管の解除とコピーだけを示す。
// 自分の商品でないときと、記録にない商品は、ページがないことを示す(行ごとの決まりで、自分の商品だけが読める)。
export default function EditProductPage({
  params,
  searchParams,
}: PageProps<"/producer/products/[productId]">) {
  return (
    <main className="mx-auto w-full max-w-form-wide flex-1 px-4 py-8">
      {/* ログインの状態と森びとの役割は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <EditProduct params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function EditProduct({
  params,
  searchParams,
}: Pick<
  PageProps<"/producer/products/[productId]">,
  "params" | "searchParams"
>) {
  const { productId } = await params;
  const { memberId, accessToken, producer } = await requireProducer(
    productEditPath(productId),
  );
  const [product, applicationFeePercent] = await Promise.all([
    getOwnProduct({ accessToken, producerId: producer.producerId }, productId),
    getOwnApplicationFeePercent({ memberId, accessToken }),
  ]);
  if (!product) {
    notFound();
  }
  if (applicationFeePercent === null) {
    // requireProducer を通った、役割が外れていない森びとでは起きない。
    throw new Error("森びとの行がありません");
  }
  const { result } = await searchParams;
  const message =
    typeof result === "string" && Object.hasOwn(PRODUCT_RESULTS, result)
      ? PRODUCT_RESULTS[result as keyof typeof PRODUCT_RESULTS]
      : null;
  const copied = result === "copied";
  // 管理者が公開停止にした商品では、公開停止であることと理由を示す(FR-180)。
  const hideReason =
    product.hiddenAt === null
      ? null
      : ((
          await listOwnProductHideReasons(
            { accessToken, producerId: producer.producerId },
            [product.productId],
          )
        ).get(product.productId) ?? null);
  const hiddenNotice =
    product.hiddenAt === null ? null : (
      <HiddenProductNotice reason={hideReason} className="mt-6" />
    );
  if (product.status === "archived") {
    return (
      <>
        <h1 className="font-heading text-title">保管中の商品</h1>
        <ProducerNav current={null} />
        <Notice kind="info" title="この商品は保管中です" className="mt-6">
          <p>
            お客さんには表示されません。内容を変更するときは、保管を解除してください。保管を解除すると、販売停止中の状態で公開に戻ります。
          </p>
        </Notice>
        {hiddenNotice}
        <p className="mt-6 text-body font-bold break-words">{product.name}</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <form action={unarchiveProductAction}>
            <input type="hidden" name="productId" value={product.productId} />
            <input type="hidden" name="view" value="archived" />
            <button
              type="submit"
              className={buttonClass({ variant: "outline", fullWidth: true })}
            >
              保管を解除する
            </button>
          </form>
          <form action={copyProductAction}>
            <input type="hidden" name="productId" value={product.productId} />
            <button
              type="submit"
              className={buttonClass({ variant: "subtle", fullWidth: true })}
            >
              コピーする
            </button>
          </form>
        </div>
        <p className="mt-6">
          <TextLink
            href={productListPath(1, "archived")}
            className="inline-flex min-h-11 items-center"
          >
            保管中の商品の一覧に戻る
          </TextLink>
        </p>
      </>
    );
  }
  const published = product.status === "published";
  return (
    <>
      <h1 className="font-heading text-title">
        {product.hiddenAt !== null
          ? "公開停止の商品を編集する"
          : published
            ? "公開中の商品を編集する"
            : "下書きの商品を編集する"}
      </h1>
      <ProducerNav current={null} />
      {hiddenNotice}
      {/* コピーした結果は、一覧から移ってきて最初に読むため、ページの上に示す。保存した結果は、送信のボタンのすぐ上に示す */}
      {copied ? (
        <Notice kind="info" className="mt-6">
          {message}
        </Notice>
      ) : null}
      <div className="mt-8">
        {/* 保存したあとは、同じページを開き直すため、版の番号でフォームを作り直す(入力の状態を、保存した値に戻す) */}
        <ProductForm
          key={product.version}
          initial={productToInput(product)}
          initialPhotos={productToPhotos(product)}
          initialTarget={{
            productId: product.productId,
            version: product.version,
          }}
          savedMessage={copied ? null : message}
          published={published}
          applicationFeePercent={applicationFeePercent}
          limits={productFormLimits}
        />
      </div>
    </>
  );
}
