import type { Metadata } from "next";
import { Suspense } from "react";

import { BackLink } from "@/components/text-link";
import { PAGE_HIDE_REASON_MAX_LENGTH } from "@/modules/producer";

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
  title: "森びとのページを公開停止にする",
  robots: { index: false, follow: false },
};

// 森びとのページを公開停止にする前の、理由を入れるページ(SCR-048 の操作。FR-300)。
// 公開停止にすると、お客さんにページが見えなくなり、森びとに理由が伝わるため、何が起きるかを示し、理由を入れてから公開停止にする。
// 開いただけでは、何も変えない。公開停止にするのは、送り元を確かめる Server Actions で受ける(AUTH-002)。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。オーナーとスタッフの両方が使える。
export default function PageHidePage({
  params,
}: PageProps<"/admin/producers/[producerId]/page-visibility/hide">) {
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      <h1 className="font-heading text-title">
        森びとのページを公開停止にする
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
  PageProps<"/admin/producers/[producerId]/page-visibility/hide">,
  "params"
>) {
  const { producerId } = await params;
  const target = await readPageVisibilityTarget(producerId);
  if (!target) {
    return <TargetNotFound />;
  }
  const { producer, page } = target;
  if (producer.removedAt) {
    return (
      <TargetUnavailable producerId={producer.id}>
        {PAGE_HIDE_MESSAGES.removed}
      </TargetUnavailable>
    );
  }
  if (page.hiddenAt) {
    return (
      <TargetUnavailable producerId={producer.id}>
        {PRODUCER_DETAIL_RESULTS.page_already_hidden}
      </TargetUnavailable>
    );
  }

  return (
    <>
      <TargetSummary target={target} />
      <p className="mt-6">公開停止にすると、次のことが起きます。</p>
      <ul className="mt-2 list-disc space-y-1 pl-6">
        <li>
          お客さんには、この森びとのページが「準備中」と表示され、内容は見えなくなります。
        </li>
        <li>この森びとの商品と注文は、変わりません。</li>
        <li>この森びとに、下に入れた理由が、メールで届きます。</li>
        <li>
          この森びとは、公開停止の間もページの内容を編集できますが、自分では公開停止を解除できません。
        </li>
        <li>公開停止にした日時、操作した管理者、理由が記録されます。</li>
      </ul>
      <ReasonForm
        mode="hide"
        producerId={producer.id}
        maxLength={PAGE_HIDE_REASON_MAX_LENGTH}
      />
      <p className="mt-6">
        <BackLink href={producerDetailPath(producer.id)}>
          公開停止にせずに、森びとの詳細に戻る
        </BackLink>
      </p>
    </>
  );
}
