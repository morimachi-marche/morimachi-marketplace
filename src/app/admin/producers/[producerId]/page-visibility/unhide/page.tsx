import type { Metadata } from "next";
import { Suspense } from "react";

import { Notice } from "@/components/notice";
import { BackLink } from "@/components/text-link";
import {
  listProducerPageOpenHides,
  PAGE_HIDE_REASON_MAX_LENGTH,
} from "@/modules/producer";

import { adminAccessToken } from "../../../../access-token";
import { ShownHide } from "../../../../shown-hide";

import { PRODUCER_DETAIL_RESULTS, producerDetailPath } from "../../../state";
import { ReasonForm } from "../reason-form";
import {
  readPageVisibilityTarget,
  TargetNotFound,
  TargetSummary,
  TargetUnavailable,
} from "../target";

export const metadata: Metadata = {
  title: "公開停止を解除する",
  robots: { index: false, follow: false },
};

// 森びとのページの公開停止を1件、解除する前の、理由を入れるページ(SCR-048 の操作。FR-304)。
// 解除する公開停止は、アドレスの ?hide= で受け取る(森びとの詳細の、1件ごとの入口から開く)。
// どの公開停止を解除するのか(日時と理由)と、解除すると何が起きるか(ほかの公開停止が残るときは、公開に戻らないこと)を示し、
// 理由を入れてから解除する。示した記録の id を、フォームで送る(Issue #490、Issue #492)。
// 開いただけでは、何も変えない。解除するのは、送り元を確かめる Server Actions で受ける(AUTH-002)。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。オーナーとスタッフの両方が使える。
export default function PageUnhidePage({
  params,
  searchParams,
}: PageProps<"/admin/producers/[producerId]/page-visibility/unhide">) {
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      <h1 className="font-heading text-title">公開停止を解除する</h1>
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
  PageProps<"/admin/producers/[producerId]/page-visibility/unhide">,
  "params" | "searchParams"
>) {
  const { producerId } = await params;
  const { hide: hideRecordId } = await searchParams;
  const target = await readPageVisibilityTarget(producerId);
  if (!target) {
    return <TargetNotFound />;
  }
  const { producer, page } = target;
  // 解除していない公開停止(理由、日時、記録の id)。公開停止でないページでは、空である。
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
  // アドレスの公開停止が、解除していない公開停止にないとき(すでに解除された、アドレスが違う)は、解除のフォームを出さない。
  const hide = hides.find((item) => item.recordId === hideRecordId);
  if (!hide) {
    return (
      <TargetUnavailable producerId={producer.id}>
        {PRODUCER_DETAIL_RESULTS.page_already_unhidden}
      </TargetUnavailable>
    );
  }
  // ほかに残る、解除していない公開停止の件数。1以上のときは、解除しても、ページは公開に戻らない。
  const remaining = hides.length - 1;
  const removed = producer.removedAt !== null;
  // 解除すると、ページは、公開停止にする前の状態に戻る(FR-305)。森びとが公開していたページだけが、お客さんに見えるようになる。
  const ready = page.publishedAt !== null;

  return (
    <>
      <TargetSummary target={target} />
      <h2 className="mt-6 font-bold">解除する公開停止</h2>
      <div className="mt-2 rounded-card border border-border p-3">
        <ShownHide hide={hide} />
      </div>
      {remaining > 0 ? (
        <Notice kind="info" role="note" className="mt-4">
          この森びとのページには、ほかに、解除していない公開停止が
          {remaining.toLocaleString("ja-JP")}
          件あります。この1件を解除しても、ページは、お客さんには「準備中」と表示されたままです。
        </Notice>
      ) : null}
      <p className="mt-6">解除すると、次のことが起きます。</p>
      <ul className="mt-2 list-disc space-y-1 pl-6">
        {remaining > 0 ? (
          <>
            <li>上の公開停止だけを解除します。ほかの公開停止は、残ります。</li>
            {removed ? (
              <li>この森びとには、メールは届きません。</li>
            ) : (
              <li>この森びとに、下に入れた理由が、メールで届きます。</li>
            )}
          </>
        ) : removed ? (
          <>
            <li>
              この森びとは、役割が外れているため、解除しても、ページは開けないままです。
            </li>
            <li>この森びとには、メールは届きません。</li>
          </>
        ) : (
          <>
            <li>
              {ready
                ? "この森びとのページが、お客さんに見えるようになります。公開停止の間に森びとが変えた内容が、そのまま出ます。"
                : "この森びとのページは、森びとが公開していないため、解除しても「準備中」のままです。森びとが「ページを公開する」を押すと、公開されます。"}
            </li>
            <li>この森びとに、下に入れた理由が、メールで届きます。</li>
          </>
        )}
        <li>解除した日時、操作した管理者、理由が記録されます。</li>
      </ul>
      {!removed && ready ? (
        <p className="mt-4">
          解除する前に、森びとの詳細の「公開の情報」で、上の理由の点が修正されていることを確かめてください。
        </p>
      ) : null}
      <ReasonForm
        mode="unhide"
        producerId={producer.id}
        hideRecordId={hide.recordId}
        maxLength={PAGE_HIDE_REASON_MAX_LENGTH}
      />
      <p className="mt-6">
        <BackLink href={producerDetailPath(producer.id)}>
          解除せずに、森びとの詳細に戻る
        </BackLink>
      </p>
    </>
  );
}
