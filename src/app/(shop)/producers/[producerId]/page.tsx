import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { TextLink } from "@/components/text-link";
import { requireEnv } from "@/lib/env";
import {
  getShopClosures,
  getPublicProducerPage,
  getPublicProducerProfile,
  listPublicPageArticles,
  producerPhotoUrl,
} from "@/modules/producer";

import {
  listPublicProducts,
  PUBLIC_PRODUCTS_LIMIT_MAX,
} from "@/modules/product";

import { toProductCards } from "../../products/product-cards";
import { legalNoticePath, producerPagePath } from "./paths";
import { ProducerPageView } from "./producer-page-view";
import { shopClosureTexts } from "../../shop-closure-text";

// 生産者のページ(SCR-010)。だれでも開ける(FR-210)。生産者が公開したページ(FR-294、FR-334)には、生産者が登録した項目を示す(FR-295)。
// 紹介の記事(FR-291)は、「こだわり」として示す。公開していない間は、準備中であることと、特定商取引法に基づく表記へのリンク(FR-013)だけを示す。準備中のページも開けるのは、
// Stripe のアカウントのウェブサイトの項目に、この URL を入れているためである。公開しているかは、データベースの行ごとの決まりが
// 決める(読めないページは、準備中か、役割が外れている)。役割が外れた生産者と、記録にない生産者は、見つからないと示す(FR-163)。
// 生産者が出品している商品を並べ、販売停止中と在庫切れの商品には、その表示を出す(FR-295、FR-299)。
// 画面では、生産者を「森びと」と書く(用語集)。
// 「シェアする」(FR-308)と、SNS で共有したときの題名と画像(FR-310)は、公開しているページにだけ付ける。
export async function generateMetadata({
  params,
}: PageProps<"/producers/[producerId]">): Promise<Metadata> {
  const { producerId } = await params;
  const published = await getPublished(producerId);
  if (!published) {
    return { title: "森びとのページ" };
  }
  const { displayName, page } = published;
  return {
    title: displayName,
    openGraph: {
      type: "website",
      title: displayName,
      url: new URL(producerPagePath(producerId), requireEnv("SITE_URL")),
      ...(page.introduction
        ? { description: shareDescription(page.introduction) }
        : {}),
      ...(page.coverPhotoPath
        ? { images: [producerPhotoUrl(page.coverPhotoPath)] }
        : {}),
    },
  };
}

export default function ProducerPage({
  params,
}: PageProps<"/producers/[producerId]">) {
  return (
    // 生産者の情報は、求めのたびに読むため、Suspense の中で読む(Next.js の Cache Components)
    <Suspense>
      <Producer params={params} />
    </Suspense>
  );
}

async function Producer({
  params,
}: Pick<PageProps<"/producers/[producerId]">, "params">) {
  const { producerId } = await params;
  // 記事は、公開しているページのものだけが読める(行ごとの決まり)。準備中のページでは、空で返る。
  const [published, articles] = await Promise.all([
    getPublished(producerId),
    listPublicPageArticles(producerId),
  ]);
  if (published) {
    // 商品は、公開しているページにだけ並べる(準備中のページには、準備中であることと表記へのリンクだけを示す。FR-294)。
    const listed = await listPublicProducts({
      producerId,
      limit: PUBLIC_PRODUCTS_LIMIT_MAX,
    });
    return (
      <ProducerPageView
        displayName={published.displayName}
        page={published.page}
        articles={articles}
        closures={shopClosureTexts(await getShopClosures(producerId))}
        products={await toProductCards(listed.products)}
        pageUrl={new URL(
          producerPagePath(producerId),
          requireEnv("SITE_URL"),
        ).toString()}
        legalNoticePath={legalNoticePath(producerId)}
      />
    );
  }
  if (!(await getPublicProducerProfile(producerId))) {
    notFound();
  }
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      <h1 className="font-heading text-title">準備中の森びと</h1>
      <p className="mt-6">この森びとのページは、準備中です。</p>
      <p className="mt-8">
        <TextLink href={legalNoticePath(producerId)}>
          特定商取引法に基づく表記
        </TextLink>
      </p>
    </main>
  );
}

// 公開しているページの表示名と中身を読む。公開していないときは null を返す。
async function getPublished(producerId: string) {
  const [profile, page] = await Promise.all([
    getPublicProducerProfile(producerId),
    getPublicProducerPage(producerId),
  ]);
  // 表示名は公開の条件に入っているため、ページが読めるときは必ずある。2つを読む間に空にされたときは、準備中とする。
  return page && profile?.displayName
    ? { displayName: profile.displayName, page }
    : null;
}

// 共有したときの説明の文。紹介文の最初の100文字にする(長い文は、SNS の側で切られるため)。
function shareDescription(introduction: string): string {
  const oneLine = introduction.replace(/\s+/g, " ").trim();
  const chars = Array.from(oneLine);
  return chars.length > 100 ? `${chars.slice(0, 100).join("")}…` : oneLine;
}
