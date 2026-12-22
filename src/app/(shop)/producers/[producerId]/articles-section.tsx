"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { buttonClass } from "@/components/button";

// 森びとのページ(SCR-010)の「こだわり」。森びとが登録した紹介の記事(FR-291)を、登録した順に並べる(FR-295)。
// 最初に出すのは3件までで、4件以上あるときは「すべて見る」で残りを出す。本文は3行まで出し、続きは「続きを読む」で開く
// (長い文でも、下の店の情報と商品が遠くならないようにするため)。配置は、見た目の案(Issue #371)の「森びとのページ」のとおり。
// 記事がないときは、見出しも含めて示さない(呼ぶ側で確かめる)。

export type ArticleView = {
  id: string;
  heading: string;
  body: string;
  photoUrl: string;
};

// 最初に出す件数。
const FIRST_COUNT = 3;

export function ArticlesSection({ articles }: { articles: ArticleView[] }) {
  const [showAll, setShowAll] = useState(false);
  const firstMore = useRef<HTMLElement>(null);
  // 「すべて見る」を押すと、ボタンが消える。読む場所を失わないよう、新しく出た最初の記事に移る。
  useEffect(() => {
    if (showAll) {
      firstMore.current?.focus({ preventScroll: true });
    }
  }, [showAll]);
  const shown = showAll ? articles : articles.slice(0, FIRST_COUNT);
  return (
    <section
      aria-labelledby="articles-heading"
      className="mt-8 bg-brand-surface py-6 pc:mt-12 pc:py-12"
    >
      <div className="mx-auto flex w-full max-w-content flex-col gap-6 px-4 tablet:px-6 pc:px-8">
        <h2
          id="articles-heading"
          className="font-heading text-heading text-brand pc:text-title"
        >
          こだわり
        </h2>
        <div className="grid gap-6 pc:grid-cols-3 pc:items-start">
          {shown.map((article, index) => (
            <Article
              key={article.id}
              article={article}
              ref={index === FIRST_COUNT ? firstMore : undefined}
            />
          ))}
        </div>
        {!showAll && articles.length > FIRST_COUNT ? (
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className={`${buttonClass({ variant: "outline", fullWidth: true })} pc:w-auto pc:self-center pc:px-7`}
          >
            こだわりをすべて見る({articles.length}件)
          </button>
        ) : null}
      </div>
    </section>
  );
}

function Article({
  article,
  ref,
}: {
  article: ArticleView;
  ref: React.Ref<HTMLElement> | undefined;
}) {
  const [open, setOpen] = useState(false);
  // 本文が3行に収まらないときだけ、「続きを読む」を出す。収まるかは、画面の幅で変わるため、表示してから測る。
  const [overflows, setOverflows] = useState(false);
  const body = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const element = body.current;
    if (!element || open) {
      return;
    }
    const measure = () =>
      setOverflows(element.scrollHeight > element.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [open]);
  const bodyId = `article-${article.id}-body`;
  return (
    <article ref={ref} tabIndex={-1} className="flex flex-col gap-2">
      <div className="relative aspect-photo w-full overflow-hidden rounded-card bg-photo">
        <Image
          src={article.photoUrl}
          // 中身の説明は登録していないため、どの記事の写真かを伝える
          alt={`${article.heading}の写真`}
          fill
          sizes="(min-width: 1024px) 340px, 100vw"
          className="object-cover"
        />
      </div>
      <h3 className="font-heading text-heading break-words pc:text-price">
        {article.heading}
      </h3>
      <p
        ref={body}
        id={bodyId}
        className={`text-body break-words whitespace-pre-wrap pc:text-card ${open ? "" : "line-clamp-3"}`}
      >
        {article.body}
      </p>
      {overflows || open ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((current) => !current)}
          className={`${buttonClass({ variant: "text" })} self-start`}
        >
          {open ? "閉じる" : "続きを読む"}
        </button>
      ) : null}
    </article>
  );
}
