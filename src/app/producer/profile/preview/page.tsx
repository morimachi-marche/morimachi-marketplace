import type { Metadata } from "next";
import { Suspense } from "react";

import { Notice } from "@/components/notice";
import { BackLink } from "@/components/text-link";
import { requireProducer } from "@/lib/current-producer";
import { requireEnv } from "@/lib/env";
import {
  getShopClosures,
  getProducerPage,
  getProducerProfile,
  listOwnPageArticles,
  producerPageState,
} from "@/modules/producer";
import {
  listPublicProducts,
  PUBLIC_PRODUCTS_LIMIT_MAX,
} from "@/modules/product";

import {
  legalNoticePath,
  producerPagePath,
} from "../../../(shop)/producers/[producerId]/paths";
import { ProducerPageView } from "../../../(shop)/producers/[producerId]/producer-page-view";
import { shopClosureTexts } from "../../../(shop)/shop-closure-text";
import { toProductCards } from "../../../(shop)/products/product-cards";
import { PAGE_PREVIEW_PATH, PAGE_STATUS_ID, PROFILE_PATH } from "../state";

export const metadata: Metadata = {
  title: "森びとのページのプレビュー",
  robots: { index: false, follow: false },
};

// 森びとが、自分のページを、お客さんと同じ表示で確かめるページ(SCR-039 から開く。FR-336)。
// 準備中のページと、管理者が公開停止にしたページは、お客さんのページ(SCR-010)に内容が出ない。公開する前と、内容を修正したあとに、
// 見え方を確かめるために要る。開いただけでは、何も変えない。
// 開けるのは、その森びとだけである。だれのページかは、URL で受け取らず、ログインの状態から決める(ほかの森びとのページを開けないようにするため)。
// 本人は、行ごとの決まりで、自分のページの情報と記事を、準備中でも読める(AUTH-039)。
// お客さんと同じ表示の部品(ProducerPageView)は、管理者が内容を確かめるページと同じものを使う。
export default function PagePreviewPage() {
  return (
    // ログインの状態と生産者の役割は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components)
    <Suspense>
      <Preview />
    </Suspense>
  );
}

async function Preview() {
  const { accessToken, producer } = await requireProducer(PAGE_PREVIEW_PATH);
  const producerId = producer.producerId;
  const [profile, page, articles, listed] = await Promise.all([
    getProducerProfile(accessToken, producerId),
    getProducerPage(accessToken, producerId),
    listOwnPageArticles({ accessToken, producerId }),
    // 商品は、お客さんのページと同じく、公開している商品を並べる(FR-295)。
    listPublicProducts({ producerId, limit: PUBLIC_PRODUCTS_LIMIT_MAX }),
  ]);
  if (!profile || !page) {
    // 行は、生産者の役割が付くときに作るため、役割が外れていない生産者では起きない。
    throw new Error("生産者の公開の情報の行がありません");
  }
  const state = {
    public: "このページは、公開中です。お客さんに、このとおりに見えています。",
    preparing: "このページは、まだ公開されていません。",
    hidden:
      "このページは、森町マルシェが公開停止にしています。お客さんには「準備中」と表示されています。",
  }[producerPageState(page)];

  return (
    <>
      {/* スマートフォンとタブレットの幅では、下のカバー画像が画面の幅いっぱいに出るため、帯との間をあける */}
      <div className="mx-auto w-full max-w-content px-4 pt-6 pb-4 pc:px-8 pc:pb-0">
        <Notice
          kind="info"
          title="プレビュー(あなただけに見える表示)です"
          role="note"
        >
          <p>{state}</p>
          <p className="mt-2">
            <BackLink href={`${PROFILE_PATH}#${PAGE_STATUS_ID}`}>
              森びとの情報に戻る
            </BackLink>
          </p>
        </Notice>
      </div>
      <ProducerPageView
        displayName={profile.displayName ?? "(表示名は、まだありません)"}
        page={page}
        articles={articles}
        closures={shopClosureTexts(await getShopClosures(producerId))}
        products={await toProductCards(listed.products)}
        pageUrl={new URL(
          producerPagePath(producerId),
          requireEnv("SITE_URL"),
        ).toString()}
        legalNoticePath={legalNoticePath(producerId)}
        showShare={false}
      />
    </>
  );
}
