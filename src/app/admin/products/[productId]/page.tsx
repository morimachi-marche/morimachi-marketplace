import type { Metadata } from "next";
import { Suspense } from "react";

import {
  getProductCheckState,
  listProductHideRecords,
  listProductOpenHides,
  listProductReports,
  PRODUCT_ADMIN_NOTE_MAX_LENGTH,
} from "@/modules/product";

import {
  submitProductCheck,
  submitProductNoteClose,
  submitProductReportClose,
} from "../actions";
import { AdminProductCheckSection } from "../admin-product-check-section";
import { AdminProductDetailView } from "../admin-product-detail-view";
import { AdminProductReportSection } from "../admin-product-reports";
import { NoteForm } from "../note-form";
import {
  ADMIN_PRODUCT_RESULTS,
  adminProductAddHidePath,
  adminProductCheckMessage,
  adminProductHidePath,
} from "../state";
import { readAdminProductTarget, TargetNotFound } from "./target";

export const metadata: Metadata = {
  title: "商品の詳細",
  robots: { index: false, follow: false },
};

// 商品の詳細(SCR-049)。管理者が、新しく公開した商品を確認済みにし、気づいた点を森びとに伝える(Issue #466)。
// 商品を公開停止にするページ、公開停止を追加するページ、1件ずつ解除するページへ進め(FR-177、FR-183)、その記録を示す(FR-184、SCR-007)。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。役割が外れた森びとの商品も開ける(公開停止のまま残った商品を解除するため)。
export default function AdminProductPage({
  params,
  searchParams,
}: PageProps<"/admin/products/[productId]">) {
  return (
    <main className="mx-auto w-full max-w-form-wide flex-1 px-4 py-8">
      {/* ログインの状態は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <Detail params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Detail({
  params,
  searchParams,
}: Pick<PageProps<"/admin/products/[productId]">, "params" | "searchParams">) {
  const { productId } = await params;
  const target = await readAdminProductTarget(productId);
  if (!target) {
    return (
      <>
        <h1 className="font-heading text-title">商品の詳細</h1>
        <TargetNotFound />
      </>
    );
  }
  const { detail } = target;
  const [openHides, records, checkState, reports] = await Promise.all([
    detail.hiddenAt
      ? listProductOpenHides(target.accessToken, [detail.productId])
      : null,
    listProductHideRecords(target.accessToken, detail.productId),
    getProductCheckState(target.accessToken, detail.productId),
    listProductReports(target.accessToken, [detail.productId], {
      onlyNeeded: false,
    }),
  ]);
  const { result } = await searchParams;
  const message =
    typeof result === "string" && Object.hasOwn(ADMIN_PRODUCT_RESULTS, result)
      ? ADMIN_PRODUCT_RESULTS[result as keyof typeof ADMIN_PRODUCT_RESULTS]
      : adminProductCheckMessage(result);
  // 確認を終えるフォームには、今、画面に示している気づいた点の id を入れる(その記録だけを終えるため)。
  const openNote = checkState.notes.find((note) => note.closedAt === null);
  const productIdField = (
    <input type="hidden" name="productId" value={detail.productId} />
  );
  return (
    <AdminProductDetailView
      product={detail}
      hides={openHides?.get(detail.productId) ?? []}
      records={records}
      message={message}
      reportSection={
        <AdminProductReportSection
          reports={reports}
          // 公開停止にできる商品(下の「商品の公開停止」の入口と同じ条件)でだけ、入口を示す。
          hidePath={
            detail.producerRemoved
              ? null
              : detail.hiddenAt !== null
                ? {
                    href: adminProductAddHidePath(detail.productId),
                    label: "公開停止を追加する手続きに進む",
                  }
                : detail.status === "published"
                  ? {
                      href: adminProductHidePath(detail.productId),
                      label: "公開停止にする手続きに進む",
                    }
                  : null
          }
          closeForm={(reportId, button) => (
            <form action={submitProductReportClose}>
              {productIdField}
              <input type="hidden" name="reportId" value={reportId} />
              {button}
            </form>
          )}
        />
      }
      checkSection={
        <AdminProductCheckSection
          state={checkState}
          // 気づいた点を伝えられるのは、お客さんに表示されている商品だけである(データベースの関数と同じ条件)。
          canSendNote={
            detail.status === "published" &&
            detail.hiddenAt === null &&
            !detail.producerRemoved
          }
          checkForm={(button) => (
            <form action={submitProductCheck}>
              {productIdField}
              {button}
            </form>
          )}
          closeForm={(button) => (
            <form action={submitProductNoteClose}>
              {productIdField}
              <input
                type="hidden"
                name="noteId"
                value={openNote?.noteId ?? ""}
              />
              {button}
            </form>
          )}
          noteForm={
            <NoteForm
              productId={detail.productId}
              maxLength={PRODUCT_ADMIN_NOTE_MAX_LENGTH}
            />
          }
        />
      }
    />
  );
}
