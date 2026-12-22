import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { BackLink } from "@/components/text-link";
import { requireProducer } from "@/lib/current-producer";
import { getOwnPageArticle, producerPhotoUrl } from "@/modules/producer";

import { ProducerNav } from "../../../producer-nav";
import { ArticleForm } from "../article-form";
import { DeleteArticle } from "../delete-article";
import { articleFormLimits } from "../form-values";
import { articleEditPath, ARTICLES_PATH } from "../state";

export const metadata: Metadata = {
  title: "記事を編集する",
};

// 紹介の記事(こだわり)の更新と削除(FR-291)。自分の記事だけを開ける。ほかの森びとの記事と、記録にない記事は、見つからないと示す。
export default function EditArticlePage({
  params,
}: PageProps<"/producer/profile/articles/[articleId]">) {
  return (
    <main className="mx-auto w-full max-w-form-wide flex-1 px-4 py-8">
      {/* ログインの状態と森びとの役割は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <EditArticle params={params} />
      </Suspense>
    </main>
  );
}

async function EditArticle({
  params,
}: Pick<PageProps<"/producer/profile/articles/[articleId]">, "params">) {
  const { articleId } = await params;
  const { accessToken, producer } = await requireProducer(
    articleEditPath(articleId),
  );
  const article = await getOwnPageArticle(
    { accessToken, producerId: producer.producerId },
    articleId,
  );
  if (!article) {
    notFound();
  }
  const initial = { heading: article.heading, body: article.body };
  const photo = {
    path: article.photoPath,
    url: producerPhotoUrl(article.photoPath),
  };
  return (
    <>
      <h1 className="font-heading text-title">記事を編集する</h1>
      <ProducerNav current={null} />
      <div className="mt-8">
        {/* Next.js は、前に開いたページを見えない状態で残し、フォームの状態も残す。保存した値が変わったときに、フォームを作り直す */}
        <ArticleForm
          key={JSON.stringify([initial, photo.path])}
          articleId={article.id}
          initial={initial}
          initialPhoto={photo}
          limits={articleFormLimits}
        />
      </div>
      <section
        aria-labelledby="delete-article-heading"
        className="mt-10 flex flex-col gap-3 border-t border-border pt-8"
      >
        <h2 id="delete-article-heading" className="font-heading text-heading">
          記事の削除
        </h2>
        <p className="text-card text-text-muted">
          削除した記事は、あなたのページから消えます。
        </p>
        <DeleteArticle articleId={article.id} heading={article.heading} />
      </section>
      <p className="mt-6">
        <BackLink href={ARTICLES_PATH}>こだわりの記事に戻る</BackLink>
      </p>
    </>
  );
}
