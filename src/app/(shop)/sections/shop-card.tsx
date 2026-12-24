import Image from "next/image";
import Link from "next/link";

import { producerPagePath } from "../producers/[producerId]/paths";

// 店のカードと、その並び。トップページのセクション(Issue #436)で、森びとを選んだセクションに使う。
// トップページのセクションに並べるのは、商品とサービスである。店のカードも、商品のカードと同じ形にし、
// 写真には、カバー画像(売っているものやサービスの画像)を、商品の写真と同じ比率で示す。
// いちばん目立つ文字は、売っているもの(サービス)にし、店の名前は、商品のカードと同じく、下に小さく示す。
// 押すと、森びとのページが開く(予約は、MVP のあとに作る)。
// 森びとの一覧(SCR-063)のカードは、店を見分けるためのもので、プロフィール画像を示す(producer-card.tsx)。

export type ShopCardData = {
  producerId: string;
  displayName: string;
  // 売っているもの(FR-332)。
  offerings: string;
  // 紹介文の冒頭。
  introductionHead: string;
  // カバー画像の URL。
  photoUrl: string;
  // プロフィール画像の URL(店の名前の横に、小さく示す)。
  profilePhotoUrl: string;
};

// 並びは、商品の一覧と同じ(スマートフォンの幅で2列、タブレットの幅で3列、パソコンの幅で4列)。
export function ShopGrid({
  shops,
  // 最初の行の画像を、先に読み込む数(ページの最初に見える画像。LCP)。
  preloadCount = 0,
}: {
  shops: readonly ShopCardData[];
  preloadCount?: number;
}) {
  return (
    <ul className="grid grid-cols-2 gap-3 tablet:grid-cols-3 tablet:gap-4 pc:grid-cols-4 pc:gap-6">
      {shops.map((shop, index) => (
        <li key={shop.producerId} className="min-w-0">
          <ShopCard shop={shop} preload={index < preloadCount} />
        </li>
      ))}
    </ul>
  );
}

export function ShopCard({
  shop,
  preload,
}: {
  shop: ShopCardData;
  preload: boolean;
}) {
  return (
    <Link
      href={producerPagePath(shop.producerId)}
      className="flex h-full flex-col overflow-hidden rounded-card border border-border bg-white text-text no-underline hover:border-brand"
    >
      <div className="relative aspect-photo bg-photo">
        <Image
          src={shop.photoUrl}
          alt=""
          fill
          preload={preload}
          sizes="(min-width: 1024px) 264px, (min-width: 600px) 33vw, 50vw"
          className="object-cover"
        />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-2.5">
        <p className="line-clamp-2 min-h-[3.2em] text-card font-bold break-words">
          {shop.offerings}
        </p>
        <p className="line-clamp-2 text-note break-words text-text-muted">
          {shop.introductionHead}
        </p>
        <div className="mt-auto flex items-center gap-2 border-t border-border pt-2">
          <span className="relative size-7 shrink-0 overflow-hidden rounded-full bg-photo-round">
            <Image
              src={shop.profilePhotoUrl}
              alt=""
              fill
              sizes="28px"
              className="object-cover"
            />
          </span>
          <span className="truncate text-note">{shop.displayName}</span>
        </div>
      </div>
    </Link>
  );
}
