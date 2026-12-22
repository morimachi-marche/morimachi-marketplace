import type { Metadata } from "next";
import { Suspense } from "react";

import { requireProducer } from "@/lib/current-producer";
import {
  ARTICLE_MAX_COUNT,
  listOwnPageArticles,
  producerPhotoUrl,
} from "@/modules/producer";

import { ProducerNav } from "../../producer-nav";
import { ArticleListView } from "./article-list-view";
import { ARTICLE_LIST_RESULTS, ARTICLES_PATH } from "./state";

export const metadata: Metadata = {
  title: "こだわりの記事",
};

// 紹介の記事(こだわり)の一覧(FR-291)。森びとの情報の画面(SCR-039)から開く。森びとが、自分のページに載せる記事を、
// 登録し、更新し、削除し、並べ替える。記事は、公開している森びとのページ(SCR-010)に「こだわり」として出る(FR-295)。
export default function ArticleListPage({
  searchParams,
}: PageProps<"/producer/profile/articles">) {
  return (
    <main className="mx-auto w-full max-w-form-wide flex-1 px-4 py-8">
      {/* ログインの状態と森びとの役割は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <ArticleList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ArticleList({
  searchParams,
}: Pick<PageProps<"/producer/profile/articles">, "searchParams">) {
  const { accessToken, producer } = await requireProducer(ARTICLES_PATH);
  const articles = await listOwnPageArticles({
    accessToken,
    producerId: producer.producerId,
  });
  const { result } = await searchParams;
  const message =
    typeof result === "string" && Object.hasOwn(ARTICLE_LIST_RESULTS, result)
      ? ARTICLE_LIST_RESULTS[result as keyof typeof ARTICLE_LIST_RESULTS]
      : null;
  return (
    <>
      <h1 className="font-heading text-title">こだわりの記事</h1>
      <ProducerNav current={null} />
      <ArticleListView
        articles={articles.map((article) => ({
          id: article.id,
          heading: article.heading,
          body: article.body,
          photoUrl: producerPhotoUrl(article.photoPath),
        }))}
        maxCount={ARTICLE_MAX_COUNT}
        message={message}
      />
    </>
  );
}
