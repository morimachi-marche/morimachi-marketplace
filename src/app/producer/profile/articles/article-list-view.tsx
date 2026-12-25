"use client";

import Image from "next/image";
import Link from "next/link";

import { buttonClass } from "@/components/button";
import { Notice } from "@/components/notice";
import { SortableList } from "@/components/sortable-list";
import { BackLink } from "@/components/text-link";

import { PROFILE_PATH } from "../state";
import { moveArticleAction } from "./actions";
import { ARTICLE_NEW_PATH, articleEditPath } from "./state";

// 紹介の記事(こだわり)の一覧の中身(FR-291)。ページ(page.tsx)が読んだ値を受け取って示すだけにする
// (作業環境で、ログインなしに画面を確かめるため)。記事を、お客さんのページに並ぶ順に並べる。行を押すと、編集の画面を開く。
// 順は、並べ替えの共通の部品(src/components/sortable-list.tsx)で、左のつまみを押したまま動かして変える。
// 削除は、押し間違いを防ぐため、編集の画面に置く。
// 行に出すのは、写真と見出しだけにする。本文を出すと、見出しの長い記事の行が高くなり、行の高さがそろわず、並べ替えにくいためである。
// 本文は、編集の画面と、お客さんのページで読める。

export type ArticleListItem = {
  id: string;
  heading: string;
  photoUrl: string;
};

export function ArticleListView({
  articles,
  maxCount,
  message,
}: {
  articles: ArticleListItem[];
  maxCount: number;
  // ほかのページから移ってきたときに示す文。
  message: string | null;
}) {
  const full = articles.length >= maxCount;
  return (
    <>
      <p className="mt-6">
        売っているものへのこだわりや、店のことを、写真と文で伝えます。あなたのページに「こだわり」として出ます。
      </p>
      {message ? (
        <Notice kind="info" className="mt-6">
          {message}
        </Notice>
      ) : null}

      <div className="mt-6 flex flex-col gap-2">
        {full ? (
          <p className="rounded-card bg-brand-surface p-4">
            記事は{maxCount}
            件まで登録できます。新しい記事を登録するには、今ある記事を削除してください。
          </p>
        ) : (
          <Link
            href={ARTICLE_NEW_PATH}
            className={buttonClass({ fullWidth: true })}
          >
            記事を登録する
          </Link>
        )}
      </div>

      {articles.length === 0 ? (
        <p className="mt-6">
          記事は、まだありません。「記事を登録する」から登録してください。
        </p>
      ) : (
        <>
          <p className="mt-6 text-note text-text-muted">
            {articles.length}件({maxCount}
            件まで)。上から順に、あなたのページに並びます。
          </p>
          <div className="mt-2">
            <SortableList
              label="記事"
              action={moveArticleAction}
              items={articles.map((article) => ({
                id: article.id,
                name: article.heading,
                content: <ArticleRow article={article} />,
              }))}
            />
          </div>
        </>
      )}
      <p className="mt-6">
        <BackLink href={PROFILE_PATH}>森びとの情報に戻る</BackLink>
      </p>
    </>
  );
}

// 記事の行の中身。押すと、編集の画面を開く。
function ArticleRow({ article }: { article: ArticleListItem }) {
  return (
    <Link
      href={articleEditPath(article.id)}
      className="flex min-w-0 items-center gap-3 py-1 text-text no-underline"
    >
      {/* 見出しがすぐ横にあるため、写真は飾りとして扱い、読み上げない */}
      <div className="relative aspect-photo w-18 shrink-0 overflow-hidden rounded-input bg-photo">
        <Image
          src={article.photoUrl}
          alt=""
          fill
          sizes="72px"
          className="object-cover"
        />
      </div>
      <p className="min-w-0 flex-1 text-body font-bold break-words">
        {article.heading}
      </p>
    </Link>
  );
}
