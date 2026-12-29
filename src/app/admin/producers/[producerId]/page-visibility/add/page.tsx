import type { Metadata } from "next";
import { Suspense } from "react";

import { Notice } from "@/components/notice";
import { BackLink } from "@/components/text-link";
import {
  listProducerPageOpenHides,
  PAGE_HIDE_REASON_MAX_LENGTH,
} from "@/modules/producer";

import { adminAccessToken } from "../../../../access-token";
import {
  PAGE_HIDE_MESSAGES,
  PRODUCER_DETAIL_RESULTS,
  producerDetailPath,
} from "../../../state";
import { ReasonForm } from "../reason-form";
import {
  readPageVisibilityTarget,
  TargetNotFound,
  TargetSummary,
  TargetUnavailable,
} from "../target";

export const metadata: Metadata = {
  title: "公開停止を追加する",
  robots: { index: false, follow: false },
};

// 公開停止の森びとのページに、別の理由の公開停止を追加する前の、理由を入れるページ(SCR-048 の操作。FR-300。Issue #492)。
// 公開停止は、問題1件ごとの記録である。公開停止のページに、別の問題が見つかったときに、解除せずに追加する。
// 開いただけでは、何も変えない。追加するのは、送り元を確かめる Server Actions で受ける(AUTH-002)。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。オーナーとスタッフの両方が使える。
export default function PageAddHidePage({
  params,
}: PageProps<"/admin/producers/[producerId]/page-visibility/add">) {
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      <h1 className="font-heading text-title">公開停止を追加する</h1>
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
  PageProps<"/admin/producers/[producerId]/page-visibility/add">,
  "params"
>) {
  const { producerId } = await params;
  const target = await readPageVisibilityTarget(producerId);
  if (!target) {
    return <TargetNotFound />;
  }
  const { producer, page } = target;
  // 公開停止にできる条件は、追加するときも同じである(データベースの関数と同じ条件)。
  if (producer.removedAt) {
    return (
      <TargetUnavailable producerId={producer.id}>
        {PAGE_HIDE_MESSAGES.removed}
      </TargetUnavailable>
    );
  }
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

  return (
    <>
      <TargetSummary target={target} />
      <Notice kind="info" role="note" className="mt-4">
        この森びとのページは、すでに公開停止になっています(解除していないものが
        {hides.length.toLocaleString("ja-JP")}
        件)。別の問題が見つかったときに、公開停止を追加します。
      </Notice>
      <p className="mt-6">追加すると、次のことが起きます。</p>
      <ul className="mt-2 list-disc space-y-1 pl-6">
        <li>
          ページは、公開停止のままです。追加した公開停止も解除するまで、お客さんには「準備中」と表示されます。
        </li>
        <li>この森びとに、下に入れた理由が、メールで届きます。</li>
        <li>追加した日時、操作した管理者、理由が記録されます。</li>
      </ul>
      <ReasonForm
        mode="add"
        producerId={producer.id}
        maxLength={PAGE_HIDE_REASON_MAX_LENGTH}
      />
      <p className="mt-6">
        <BackLink href={producerDetailPath(producer.id)}>
          追加せずに、森びとの詳細に戻る
        </BackLink>
      </p>
    </>
  );
}
