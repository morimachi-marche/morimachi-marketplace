import type { Metadata } from "next";
import { Suspense } from "react";

import { BackLink } from "@/components/text-link";
import {
  getProducerPageHide,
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
  title: "森びとのページの公開停止を解除する",
  robots: { index: false, follow: false },
};

// 森びとのページの公開停止を解除する前の、理由を入れるページ(SCR-048 の操作。FR-304)。
// 解除すると、森びとが公開していたページは、お客さんに見えるようになるため、何が起きるかを示し、理由を入れてから解除する。
// どの公開停止を解除するのか(日時と理由)を示し、その記録の id を、フォームで送る(Issue #490)。
// 開いただけでは、何も変えない。解除するのは、送り元を確かめる Server Actions で受ける(AUTH-002)。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。オーナーとスタッフの両方が使える。
export default function PageUnhidePage({
  params,
}: PageProps<"/admin/producers/[producerId]/page-visibility/unhide">) {
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      <h1 className="font-heading text-title">
        森びとのページの公開停止を解除する
      </h1>
      {/* セッションは、リクエストのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <Confirmation params={params} />
      </Suspense>
    </main>
  );
}

async function Confirmation({
  params,
}: Pick<
  PageProps<"/admin/producers/[producerId]/page-visibility/unhide">,
  "params"
>) {
  const { producerId } = await params;
  const target = await readPageVisibilityTarget(producerId);
  if (!target) {
    return <TargetNotFound />;
  }
  const { producer, page } = target;
  // 今の公開停止(理由、日時、記録の id)。公開停止でないページでは、null である。
  const hide = page.hiddenAt
    ? await getProducerPageHide(await adminAccessToken(), producer.id)
    : null;
  if (!hide) {
    return (
      <TargetUnavailable producerId={producer.id}>
        {PRODUCER_DETAIL_RESULTS.page_not_hidden}
      </TargetUnavailable>
    );
  }
  const removed = producer.removedAt !== null;
  // 解除すると、ページは、公開停止にする前の状態に戻る(FR-305)。森びとが公開していたページだけが、お客さんに見えるようになる。
  const ready = page.publishedAt !== null;

  return (
    <>
      <TargetSummary target={target} />
      <ShownHide hide={hide} />
      <p className="mt-6">解除すると、次のことが起きます。</p>
      <ul className="mt-2 list-disc space-y-1 pl-6">
        {removed ? (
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
          解除する前に、森びとの詳細の「公開の情報」で、内容が修正されていることを確かめてください。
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
