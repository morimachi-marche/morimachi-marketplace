import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { BackLink } from "@/components/text-link";
import { requireProducer } from "@/lib/current-producer";
import { ARTICLE_MAX_COUNT, listOwnPageArticles } from "@/modules/producer";

import { ProducerNav } from "../../../producer-nav";
import { ArticleForm } from "../article-form";
import { articleFormLimits } from "../form-values";
import { ARTICLE_NEW_PATH, ARTICLES_PATH } from "../state";

export const metadata: Metadata = {
  title: "記事を登録する",
};

// 紹介の記事(こだわり)の登録(FR-291)。すでに上限の件数があるときは、一覧に戻す(一覧が、登録できない理由を示す)。
export default function NewArticlePage() {
  return (
    <main className="mx-auto w-full max-w-form-wide flex-1 px-4 py-8">
      {/* ログインの状態と森びとの役割は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <NewArticle />
      </Suspense>
    </main>
  );
}

async function NewArticle() {
  const { accessToken, producer } = await requireProducer(ARTICLE_NEW_PATH);
  const articles = await listOwnPageArticles({
    accessToken,
    producerId: producer.producerId,
  });
  if (articles.length >= ARTICLE_MAX_COUNT) {
    redirect(ARTICLES_PATH);
  }
  return (
    <>
      <h1 className="font-heading text-title">記事を登録する</h1>
      <ProducerNav current={null} />
      <div className="mt-8">
        <ArticleForm
          articleId={null}
          initial={{ heading: "", body: "" }}
          initialPhoto={null}
          limits={articleFormLimits}
        />
      </div>
      <p className="mt-6">
        <BackLink href={ARTICLES_PATH}>こだわりの記事に戻る</BackLink>
      </p>
    </>
  );
}
