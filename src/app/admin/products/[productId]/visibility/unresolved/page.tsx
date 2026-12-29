import type { Metadata } from "next";
import { Suspense } from "react";

import {
  listProductOpenHides,
  PRODUCT_HIDE_REASON_MAX_LENGTH,
} from "@/modules/product";

import { UnresolvedNoteForm } from "../../../../unresolved-note-form";
import { UnresolvedNoteView } from "../../../../unresolved-note-view";
import { submitProductHideUnresolved } from "../../../actions";
import { ADMIN_PRODUCT_RESULTS, adminProductPath } from "../../../state";
import {
  readAdminProductTarget,
  TargetNotFound,
  TargetUnavailable,
} from "../../target";
import { TargetSummary } from "../confirmation-view";

export const metadata: Metadata = {
  title: "修正が済んでいないことを伝える",
  robots: { index: false, follow: false },
};

// 商品の公開停止の1件について、修正が済んでいないことを伝える前の、内容を入れるページ(SCR-049 の操作。FR-354。Issue #478)。
// 伝える公開停止は、アドレスの ?hide= で受け取る(商品の詳細の、修正の報告がある公開停止の入口から開く)。
// どの公開停止についてか(日時、理由、報告の日時)と、伝えると何が起きるかを示し、内容を入れてから伝える。
// 示した記録の id と、報告の日時を、フォームで送る(画面を開いたあとに、森びとがもう一度報告したときに、
// 確認していない修正に答えないため)。
// 開いただけでは、何も変えない。伝えるのは、送り元を確かめる Server Actions で受ける(AUTH-002)。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。オーナーとスタッフの両方が使える。
export default function ProductHideUnresolvedPage({
  params,
  searchParams,
}: PageProps<"/admin/products/[productId]/visibility/unresolved">) {
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      <h1 className="font-heading text-title">
        修正が済んでいないことを伝える
      </h1>
      {/* セッションは、リクエストのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <Confirmation params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Confirmation({
  params,
  searchParams,
}: Pick<
  PageProps<"/admin/products/[productId]/visibility/unresolved">,
  "params" | "searchParams"
>) {
  const { productId } = await params;
  const { hide: hideRecordId } = await searchParams;
  const target = await readAdminProductTarget(productId);
  if (!target) {
    return <TargetNotFound />;
  }
  const { detail } = target;
  const hides = detail.hiddenAt
    ? ((await listProductOpenHides(target.accessToken, [detail.productId])).get(
        detail.productId,
      ) ?? [])
    : [];
  if (hides.length === 0) {
    return (
      <TargetUnavailable productId={detail.productId}>
        {ADMIN_PRODUCT_RESULTS.not_hidden}
      </TargetUnavailable>
    );
  }
  // アドレスの公開停止が、解除していない公開停止にないとき(すでに解除された、アドレスが違う)は、フォームを出さない。
  const hide = hides.find((item) => item.recordId === hideRecordId);
  if (!hide) {
    return (
      <TargetUnavailable productId={detail.productId}>
        {ADMIN_PRODUCT_RESULTS.already_unhidden}
      </TargetUnavailable>
    );
  }
  if (detail.producerRemoved) {
    return (
      <TargetUnavailable productId={detail.productId}>
        {ADMIN_PRODUCT_RESULTS.unresolved_removed}
      </TargetUnavailable>
    );
  }
  // 修正の報告がない公開停止(すでに伝えた、報告がまだない)には、伝えられない。
  if (hide.fixReportedAt === null) {
    return (
      <TargetUnavailable productId={detail.productId}>
        {ADMIN_PRODUCT_RESULTS.unresolved_not_reported}
      </TargetUnavailable>
    );
  }
  return (
    <UnresolvedNoteView
      target={<TargetSummary detail={detail} />}
      hide={{ ...hide, fixReportedAt: hide.fixReportedAt }}
      form={
        <UnresolvedNoteForm
          action={submitProductHideUnresolved}
          fields={{
            productId: detail.productId,
            hideRecordId: hide.recordId,
            fixReportedAt: hide.fixReportedAt,
          }}
          maxLength={PRODUCT_HIDE_REASON_MAX_LENGTH}
        />
      }
      back={{
        href: adminProductPath(detail.productId),
        label: "伝えずに、商品の詳細に戻る",
      }}
    />
  );
}
