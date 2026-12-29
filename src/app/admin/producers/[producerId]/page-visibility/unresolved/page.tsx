import type { Metadata } from "next";
import { Suspense } from "react";

import {
  listProducerPageOpenHides,
  PAGE_HIDE_REASON_MAX_LENGTH,
} from "@/modules/producer";

import { adminAccessToken } from "../../../../access-token";
import { UnresolvedNoteForm } from "../../../../unresolved-note-form";
import { UnresolvedNoteView } from "../../../../unresolved-note-view";
import { PRODUCER_DETAIL_RESULTS, producerDetailPath } from "../../../state";
import { submitPageHideUnresolved } from "../../actions";
import {
  readPageVisibilityTarget,
  TargetNotFound,
  TargetSummary,
  TargetUnavailable,
} from "../target";

export const metadata: Metadata = {
  title: "修正が済んでいないことを伝える",
  robots: { index: false, follow: false },
};

// 森びとのページの公開停止の1件について、修正が済んでいないことを伝える前の、内容を入れるページ(SCR-048 の操作。FR-356。Issue #478)。
// 作りは、商品の公開停止のページ(admin/products/[productId]/visibility/unresolved)と同じである。
// 開いただけでは、何も変えない。伝えるのは、送り元を確かめる Server Actions で受ける(AUTH-002)。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。オーナーとスタッフの両方が使える。
export default function PageHideUnresolvedPage({
  params,
  searchParams,
}: PageProps<"/admin/producers/[producerId]/page-visibility/unresolved">) {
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
  PageProps<"/admin/producers/[producerId]/page-visibility/unresolved">,
  "params" | "searchParams"
>) {
  const { producerId } = await params;
  const { hide: hideRecordId } = await searchParams;
  const target = await readPageVisibilityTarget(producerId);
  if (!target) {
    return <TargetNotFound />;
  }
  const { producer, page } = target;
  const hides = page.hiddenAt
    ? await listProducerPageOpenHides(await adminAccessToken(), producer.id)
    : [];
  if (hides.length === 0) {
    return (
      <TargetUnavailable producerId={producer.id}>
        {PRODUCER_DETAIL_RESULTS.page_not_hidden}
      </TargetUnavailable>
    );
  }
  // アドレスの公開停止が、解除していない公開停止にないとき(すでに解除された、アドレスが違う)は、フォームを出さない。
  const hide = hides.find((item) => item.recordId === hideRecordId);
  if (!hide) {
    return (
      <TargetUnavailable producerId={producer.id}>
        {PRODUCER_DETAIL_RESULTS.page_already_unhidden}
      </TargetUnavailable>
    );
  }
  if (producer.removedAt !== null) {
    return (
      <TargetUnavailable producerId={producer.id}>
        {PRODUCER_DETAIL_RESULTS.page_unresolved_removed}
      </TargetUnavailable>
    );
  }
  // 修正の報告がない公開停止(すでに伝えた、報告がまだない)には、伝えられない。
  if (hide.fixReportedAt === null) {
    return (
      <TargetUnavailable producerId={producer.id}>
        {PRODUCER_DETAIL_RESULTS.page_unresolved_not_reported}
      </TargetUnavailable>
    );
  }
  return (
    <UnresolvedNoteView
      target={<TargetSummary target={target} />}
      hide={{ ...hide, fixReportedAt: hide.fixReportedAt }}
      form={
        <UnresolvedNoteForm
          action={submitPageHideUnresolved}
          fields={{
            producerId: producer.id,
            hideRecordId: hide.recordId,
            fixReportedAt: hide.fixReportedAt,
          }}
          maxLength={PAGE_HIDE_REASON_MAX_LENGTH}
        />
      }
      back={{
        href: producerDetailPath(producer.id),
        label: "伝えずに、森びとの詳細に戻る",
      }}
    />
  );
}
