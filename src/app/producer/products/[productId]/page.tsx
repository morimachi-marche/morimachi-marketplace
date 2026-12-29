import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Notice } from "@/components/notice";
import { requireProducer } from "@/lib/current-producer";
import {
  getOwnProduct,
  listOwnProductOpenHides,
  listOwnProductNotes,
} from "@/modules/product";
import { getOwnApplicationFeePercent } from "@/modules/producer";

import {
  productFormLimits,
  productToInput,
  productToPhotos,
} from "../form-values";
import { AdminNoteNotice } from "../admin-note-notice";
import { HiddenProductNotice } from "../hidden-notice";
import { ProductForm } from "../product-form";
import { productEditPath, PRODUCT_RESULTS } from "../state";

export const metadata: Metadata = {
  title: "商品を編集する",
};

// 商品の更新(SCR-038)。下書きは、下書きのまま保存するか、公開する。公開中の商品と、森びとが非公開にした商品は、
// 出品の条件を満たす値でだけ保存する(FR-312、FR-324)。販売を止める、非公開にする、公開する操作は、商品の一覧(SCR-037)の
// カードで行う。この画面には置かない。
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
  const copied = result === "copied";
  // 管理者が公開停止にした商品では、公開停止であることと、解除されていない公開停止の理由を、すべて示す(FR-180)。
  const hides =
    product.hiddenAt === null
      ? []
      : ((
          await listOwnProductOpenHides(
            { accessToken, producerId: producer.producerId },
            [product.productId],
          )
        ).get(product.productId) ?? []);
  // 修正を報告した結果の文は、答えを待っている報告があるときだけ示す。管理者が答えたあとや、解除したあとに、
  // 同じアドレスを開き直したときに、「確認をお待ちください。」と出さないためである。
  const message =
    typeof result === "string" &&
    Object.hasOwn(PRODUCT_RESULTS, result) &&
    (result !== "fix_reported" ||
      hides.some((hide) => hide.fixReportedAt !== null))
      ? PRODUCT_RESULTS[result as keyof typeof PRODUCT_RESULTS]
      : null;
  const hiddenNotice =
    product.hiddenAt === null ? null : (
      <HiddenProductNotice hides={hides} className="mt-6" />
    );
  // 森町マルシェから、気づいた点が届いている商品では、その内容を示す(Issue #466)。公開停止の商品では、公開停止の案内だけを示す。
  const adminNote =
    product.hiddenAt !== null
      ? null
      : ((
          await listOwnProductNotes(
            { accessToken, producerId: producer.producerId },
            [product.productId],
          )
        )[0] ?? null);
  // 公開した商品と非公開の商品は、出品の条件を満たす値でだけ保存でき、受け渡しの方法を変えられない(FR-312)。
  const published = product.status !== "draft";
  return (
    <>
      <h1 className="font-heading text-title">
        {product.hiddenAt !== null
          ? "公開停止の商品を編集する"
          : product.status === "archived"
            ? "非公開の商品を編集する"
            : published
              ? "公開中の商品を編集する"
              : "下書きの商品を編集する"}
      </h1>
      {hiddenNotice}
      {adminNote ? (
        <AdminNoteNotice
          body={adminNote.body}
          sentAt={adminNote.sentAt}
          className="mt-6"
        />
      ) : null}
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
          shownHideIds={hides.map((hide) => hide.recordId)}
          applicationFeePercent={applicationFeePercent}
          limits={productFormLimits}
        />
      </div>
    </>
  );
}
