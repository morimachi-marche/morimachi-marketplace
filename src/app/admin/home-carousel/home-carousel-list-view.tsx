import Image from "next/image";
import Link from "next/link";

import { buttonClass } from "@/components/button";
import { Notice } from "@/components/notice";
import { SortableList } from "@/components/sortable-list";
import { BackLink } from "@/components/text-link";

import { ADMIN_HOME_SETTINGS_PATH } from "../admin-paths";
import { moveSlideAction } from "./actions";
import { HOME_CAROUSEL_NEW_PATH, homeCarouselEditPath } from "./state";

// カルーセルの画像の一覧の中身。ページ(page.tsx)が読んだ値を受け取って示すだけにする(作業環境で、ログインなしに画面を確かめるため)。
// 画像を、カルーセルに並ぶ順に並べる。行を押すと、編集の画面を開く。順は、つまみを押したまま動かして変える。
// 削除は、押し間違いを防ぐため、編集の画面に置く。

export type SlideRow = {
  slideId: string;
  photoUrl: string;
  heading: string;
  note: string;
  linkPath: string;
};

export function HomeCarouselListView({
  slides,
  maxCount,
  message,
}: {
  slides: SlideRow[];
  maxCount: number;
  // ほかのページから移ってきたときに示す文。
  message: string | null;
}) {
  const full = slides.length >= maxCount;
  return (
    <>
      <p className="mt-6">
        トップページのいちばん上に、横に流れる画像を並べます。おすすめの商品やサービス、催しの案内に使えます。
      </p>
      {message ? (
        <Notice kind="info" className="mt-6">
          {message}
        </Notice>
      ) : null}

      <div className="mt-6">
        {full ? (
          <p className="rounded-card bg-brand-surface p-4">
            画像は{maxCount}
            枚まで登録できます。新しい画像を登録するには、今ある画像を削除してください。
          </p>
        ) : (
          <Link
            href={HOME_CAROUSEL_NEW_PATH}
            className={buttonClass({ fullWidth: true })}
          >
            画像を登録する
          </Link>
        )}
      </div>

      {slides.length === 0 ? (
        <p className="mt-6">
          画像は、まだありません。1枚も登録していない間は、トップページにカルーセルは出ません。
        </p>
      ) : (
        <div className="mt-6">
          <p className="mb-2 text-note text-text-muted">
            {slides.length}枚({maxCount}
            枚まで)。上から順に、カルーセルに流れます。
          </p>
          <SortableList
            label="カルーセルの画像"
            action={moveSlideAction}
            items={slides.map((slide) => ({
              id: slide.slideId,
              name: slide.heading,
              content: <SlideRowLink slide={slide} />,
            }))}
          />
        </div>
      )}
      <p className="mt-6">
        <BackLink href={ADMIN_HOME_SETTINGS_PATH}>
          トップページの設定に戻る
        </BackLink>
      </p>
    </>
  );
}

function SlideRowLink({ slide }: { slide: SlideRow }) {
  return (
    <Link
      href={homeCarouselEditPath(slide.slideId)}
      className="flex min-h-11 items-center gap-3 py-1 text-text no-underline"
    >
      <span className="relative aspect-photo w-20 shrink-0 overflow-hidden rounded-input bg-photo">
        {/* 見出しがすぐ横にあるため、写真は飾りとして扱い、読み上げない */}
        <Image
          src={slide.photoUrl}
          alt=""
          fill
          sizes="80px"
          className="object-cover"
        />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-body font-bold break-words">{slide.heading}</span>
        {slide.note ? (
          <span className="text-note break-words text-text-muted">
            {slide.note}
          </span>
        ) : null}
        <span className="text-note break-all text-text-muted">
          開くページ: {slide.linkPath}
        </span>
      </span>
    </Link>
  );
}
