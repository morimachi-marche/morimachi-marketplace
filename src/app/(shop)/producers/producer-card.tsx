import Image from "next/image";
import Link from "next/link";

import { producerPagePath } from "./[producerId]/paths";

// 森びとのカードと、その並び(SCR-063。FR-296)。
// 画像は、プロフィール画像を正方形で示す。カバー画像は、売っているものの画像のため、商品のカードと見分けられない。
// 商品のカードにも、同じプロフィール画像を小さく示している(同じ森びとだと分かる)。
// 並びは、スマートフォンの幅で1列、タブレットの幅で2列、パソコンの幅で3列(globals.css の「画面の幅と列」)。

export type ProducerCardData = {
  producerId: string;
  displayName: string;
  // 売っているもの(FR-332)。
  offerings: string;
  // 紹介文の冒頭。
  introductionHead: string;
  // プロフィール画像の URL。
  photoUrl: string;
};

export function ProducerGrid({
  producers,
  // 最初の行の画像を、先に読み込む数(ページの最初に見える画像。LCP)。
  preloadCount = 0,
}: {
  producers: readonly ProducerCardData[];
  preloadCount?: number;
}) {
  return (
    <ul className="grid grid-cols-1 gap-4 tablet:grid-cols-2 pc:grid-cols-3 pc:gap-6">
      {producers.map((producer, index) => (
        <li key={producer.producerId} className="min-w-0">
          <ProducerCard producer={producer} preload={index < preloadCount} />
        </li>
      ))}
    </ul>
  );
}

export function ProducerCard({
  producer,
  preload,
}: {
  producer: ProducerCardData;
  preload: boolean;
}) {
  return (
    <Link
      href={producerPagePath(producer.producerId)}
      className="flex h-full flex-col overflow-hidden rounded-card border border-border bg-white text-text no-underline hover:border-brand"
    >
      <div className="relative aspect-square bg-photo">
        <Image
          src={producer.photoUrl}
          alt=""
          fill
          preload={preload}
          sizes="(min-width: 1024px) 352px, (min-width: 600px) 50vw, 100vw"
          className="object-cover"
        />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <p className="text-note break-words text-text-muted">
          {producer.offerings}
        </p>
        <p className="font-heading text-price break-words">
          {producer.displayName}
        </p>
        <p className="line-clamp-2 text-card break-words">
          {producer.introductionHead}
        </p>
      </div>
    </Link>
  );
}
