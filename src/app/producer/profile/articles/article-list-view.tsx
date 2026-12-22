"use client";

import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import Image from "next/image";
import Link from "next/link";
import {
  startTransition,
  useActionState,
  useEffect,
  useId,
  useOptimistic,
} from "react";

import { buttonClass } from "@/components/button";
import { Notice } from "@/components/notice";
import { BackLink } from "@/components/text-link";

import { PROFILE_PATH } from "../state";
import { moveArticleAction } from "./actions";
import {
  ARTICLE_NEW_PATH,
  articleEditPath,
  initialMoveArticleState,
  type MoveArticleState,
  type MoveVia,
} from "./state";

// 紹介の記事(こだわり)の一覧の中身(FR-291)。ページ(page.tsx)が読んだ値を受け取って示すだけにする
// (作業環境で、ログインなしに画面を確かめるため)。記事を、お客さんのページに並ぶ順に並べる。行を押すと、編集の画面を開く。
// 順は、左のつまみを押したまま動かすか、右の「↑」「↓」で1つずつ動かす(引いて動かす操作だけにしない。WCAG 2.2 の 2.5.7)。
// つまみだけを動かせるようにするのは、行を押す操作(編集を開く)と、画面を上下に動かす操作と、ぶつからないようにするためである。
// 削除は、押し間違いを防ぐため、編集の画面に置く。

export type ArticleListItem = {
  id: string;
  heading: string;
  body: string;
  photoUrl: string;
};

// 動かしたことを、読み上げで伝えるのは、下の role="status" の文だけにする(部品の英語の知らせを出さない)。
const NO_ANNOUNCEMENTS = {
  onDragStart: () => undefined,
  onDragOver: () => undefined,
  onDragEnd: () => undefined,
  onDragCancel: () => undefined,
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
  const [moveState, moveAction, moving] = useActionState(
    moveArticleAction,
    initialMoveArticleState,
  );
  // 動かした順を、保存が終わる前に、先に画面に示す。保存が終わると、読み直した順に置き換わる。
  const [shown, showOrder] = useOptimistic(articles);
  const dndId = useId();
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { distance: 4 } }),
  );
  // 動かしたあとは、同じ記事の、同じ操作の場所に戻る(続けて動かせるようにする)。端に着いて押せなくなったときは、逆の向きのボタンに移る。
  useEffect(() => {
    if (moveState.status !== "moved" && moveState.status !== "unchanged") {
      return;
    }
    const order: MoveVia[] =
      moveState.via === "up"
        ? ["up", "down"]
        : moveState.via === "down"
          ? ["down", "up"]
          : ["drag"];
    const button = order
      .map((via) =>
        document.getElementById(moveControlId(moveState.articleId, via)),
      )
      .find(
        (element): element is HTMLButtonElement =>
          element instanceof HTMLButtonElement && !element.disabled,
      );
    button?.focus({ preventScroll: moveState.via === "drag" });
  }, [moveState]);

  function move(articleId: string, toIndex: number, via: MoveVia) {
    const fromIndex = shown.findIndex((item) => item.id === articleId);
    if (fromIndex === -1 || toIndex < 0 || toIndex >= shown.length) {
      return;
    }
    const formData = new FormData();
    formData.set("articleId", articleId);
    formData.set("position", String(toIndex + 1));
    formData.set("via", via);
    startTransition(() => {
      showOrder(arrayMove(shown, fromIndex, toIndex));
      moveAction(formData);
    });
  }

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) {
      return;
    }
    move(
      String(active.id),
      shown.findIndex((item) => item.id === over.id),
      "drag",
    );
  }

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

      {shown.length === 0 ? (
        <p className="mt-6">
          記事は、まだありません。「記事を登録する」から登録してください。
        </p>
      ) : (
        <>
          <p className="mt-6 text-note text-text-muted">
            {shown.length}件({maxCount}
            件まで)。上から順に、あなたのページに並びます。
          </p>
          {shown.length > 1 ? (
            <p className="mt-2 flex items-start gap-2 rounded-card bg-brand-surface p-3 text-card">
              <span className="mt-0.5 shrink-0 text-brand">
                <GripIcon />
              </span>
              <span>
                を押したまま上下に動かすと、順番を変えられます。「↑」「↓」でも、1つずつ動かせます。
              </span>
            </p>
          ) : null}
          <p role="status" className="sr-only">
            {moveMessage(moveState, shown)}
          </p>
          <DndContext
            id={dndId}
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={onDragEnd}
            accessibility={{ announcements: NO_ANNOUNCEMENTS }}
          >
            <SortableContext
              items={shown.map((item) => item.id)}
              strategy={verticalListSortingStrategy}
            >
              <ol aria-label="記事" className="mt-2 border-t border-border">
                {shown.map((article, index) => (
                  <ArticleItem
                    key={article.id}
                    article={article}
                    index={index}
                    count={shown.length}
                    moving={moving}
                    onMove={move}
                  />
                ))}
              </ol>
            </SortableContext>
          </DndContext>
        </>
      )}
      <p className="mt-6">
        <BackLink href={PROFILE_PATH}>森びとの情報に戻る</BackLink>
      </p>
    </>
  );
}

function moveControlId(articleId: string, via: MoveVia): string {
  return `article-${articleId}-${via}`;
}

// 順を変えた結果を、読み上げで伝える文。見た目では、記事が動いたことで分かる。
function moveMessage(
  state: MoveArticleState,
  articles: ArticleListItem[],
): string {
  if (state.status === "idle") {
    return "";
  }
  if (state.status === "missing") {
    return "記事を動かせませんでした。一覧を読み直しました。";
  }
  const index = articles.findIndex((item) => item.id === state.articleId);
  if (index === -1) {
    return "";
  }
  return `「${articles[index].heading}」は、${articles.length}件のうち${index + 1}番目です。`;
}

function ArticleItem({
  article,
  index,
  count,
  moving,
  onMove,
}: {
  article: ArticleListItem;
  index: number;
  count: number;
  // 順の保存が終わるまで、次の操作を受け付けない。
  moving: boolean;
  onMove: (articleId: string, toIndex: number, via: MoveVia) => void;
}) {
  const {
    setNodeRef,
    setActivatorNodeRef,
    listeners,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: article.id, disabled: moving || count < 2 });
  return (
    <li
      ref={setNodeRef}
      style={{
        transform: transform
          ? `translate3d(${transform.x}px, ${transform.y}px, 0)`
          : undefined,
        transition,
      }}
      className={`flex items-center gap-1 border-b border-border bg-white py-2 ${
        isDragging ? "relative z-10 shadow-float" : ""
      }`}
    >
      {count > 1 ? (
        // つまみ。指とマウスで動かすためのもので、キーボードと読み上げでは、右の「↑」「↓」を使う
        <button
          ref={setActivatorNodeRef}
          id={moveControlId(article.id, "drag")}
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          data-drag-handle
          disabled={moving}
          {...listeners}
          className="flex min-h-11 w-9 shrink-0 cursor-grab touch-none items-center justify-center self-stretch text-text-muted active:cursor-grabbing disabled:cursor-not-allowed"
        >
          <GripIcon />
        </button>
      ) : null}
      <Link
        href={articleEditPath(article.id)}
        className="flex min-w-0 flex-1 items-center gap-3 py-1 text-text no-underline"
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
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="text-body font-bold break-words">{article.heading}</p>
          <p className="line-clamp-2 text-note break-words text-text-muted">
            {article.body}
          </p>
        </div>
      </Link>
      {count > 1 ? (
        <div className="flex shrink-0 flex-col">
          {(["up", "down"] as const).map((via) => (
            <button
              key={via}
              id={moveControlId(article.id, via)}
              type="button"
              disabled={
                moving || (via === "up" ? index === 0 : index === count - 1)
              }
              aria-label={`「${article.heading}」を${via === "up" ? "上" : "下"}へ動かす`}
              onClick={() =>
                onMove(article.id, via === "up" ? index - 1 : index + 1, via)
              }
              className="flex size-11 items-center justify-center rounded-full text-brand hover:bg-brand-surface focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-info disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ArrowIcon direction={via} />
            </button>
          ))}
        </div>
      ) : null}
    </li>
  );
}

function Icon({ children }: { children: React.ReactNode }) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      {children}
    </svg>
  );
}

function GripIcon() {
  return (
    <Icon>
      <path d="M5 8h14M5 12h14M5 16h14" />
    </Icon>
  );
}

function ArrowIcon({ direction }: { direction: "up" | "down" }) {
  return (
    <Icon>
      {direction === "up" ? (
        <path d="M12 19V5M6 11l6-6 6 6" />
      ) : (
        <path d="M12 5v14M6 13l6 6 6-6" />
      )}
    </Icon>
  );
}
