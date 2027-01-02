import type { Metadata } from "next";
import { Suspense } from "react";

import { Notice } from "@/components/notice";
import { BackLink } from "@/components/text-link";
import { requireEnv } from "@/lib/env";
import {
  getShopClosures,
  listProducerPageArticles,
  missingForPublicPage,
} from "@/modules/producer";

import {
  legalNoticePath,
  producerPagePath,
} from "../../../../(shop)/producers/[producerId]/paths";
import { ProducerPageView } from "../../../../(shop)/producers/[producerId]/producer-page-view";
import { shopClosureTexts } from "../../../../(shop)/shop-closure-text";
import { adminAccessToken } from "../../../access-token";
import { producerDetailPath } from "../../state";
import {
  readPageVisibilityTarget,
  TargetNotFound,
} from "../page-visibility/target";

export const metadata: Metadata = {
  title: "森びとのページの内容",
  robots: { index: false, follow: false },
};

// 管理者が、森びとのページの内容を、お客さんと同じ表示で確かめるページ(SCR-048 から開く。FR-300、FR-304)。
// 公開停止のページと準備中のページは、お客さんのページ(SCR-010)に内容が出ない。公開停止の理由になった内容と、森びとが修正した内容を、
// 管理者が確かめてから、公開停止にし、公開停止を解除するために要る。開いただけでは、何も変えない。
// 管理者は、行ごとの決まりで、どの森びとのページの情報と記事も読める(AUTH-039)。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。
export default function PagePreviewPage({
  params,
}: PageProps<"/admin/producers/[producerId]/page-preview">) {
  return (
    // セッションは、リクエストのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components)
    <Suspense>
      <Preview params={params} />
    </Suspense>
  );
}

async function Preview({
  params,
}: Pick<PageProps<"/admin/producers/[producerId]/page-preview">, "params">) {
  const { producerId } = await params;
  const target = await readPageVisibilityTarget(producerId);
  if (!target) {
    return (
      <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
        <h1 className="font-heading text-title">森びとのページの内容</h1>
        <TargetNotFound />
      </main>
    );
  }
  const { producer, page, displayName } = target;
  const articles = await listProducerPageArticles(
    await adminAccessToken(),
    producer.id,
  );
  const state = producer.removedAt
    ? "この森びとは、役割が外れています。お客さんは、このページを開けません。"
    : page.hiddenAt
      ? "このページは、公開停止です。お客さんには「準備中」と表示されています。"
      : page.publishedAt
        ? "このページは、公開中です。お客さんに、このとおりに見えています。"
        : missingForPublicPage(displayName, page).length > 0
          ? "このページは、公開に必要な項目がそろっていないため、準備中です。お客さんには「準備中」と表示されています。"
          : "このページは、森びとがまだ公開していないため、準備中です。お客さんには「準備中」と表示されています。";

  return (
    <>
      {/* スマートフォンとタブレットの幅では、下のカバー画像が画面の幅いっぱいに出るため、帯との間をあける */}
      <div className="mx-auto w-full max-w-content px-4 pt-6 pb-4 pc:px-8 pc:pb-0">
        <Notice
          kind="info"
          title="管理者が内容を確かめるための表示です"
          role="note"
        >
          <p>{state}</p>
          <p className="mt-2">
            <BackLink href={producerDetailPath(producer.id)}>
              森びとの詳細に戻る
            </BackLink>
          </p>
        </Notice>
      </div>
      <ProducerPageView
        displayName={displayName ?? "(表示名は、まだありません)"}
        page={page}
        articles={articles}
        closures={shopClosureTexts(await getShopClosures(producer.id))}
        pageUrl={new URL(
          producerPagePath(producer.id),
          requireEnv("SITE_URL"),
        ).toString()}
        legalNoticePath={legalNoticePath(producer.id)}
        showShare={false}
      />
    </>
  );
}
