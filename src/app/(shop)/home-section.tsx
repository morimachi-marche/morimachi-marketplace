import Link from "next/link";

import { buttonClass } from "@/components/button";
import { CardRow } from "@/components/card-row";

import { ProductCard } from "./products/product-card";
import type { HomeSectionData } from "./sections/home-section-data";
import { homeSectionPath } from "./sections/paths";
import { ShopCard } from "./sections/shop-card";

// トップページのセクション(Issue #436)。管理者が付けた見出しと、その下の一言、カードの並び(1段。横に送る)を示す。
// 並べるのは、商品とサービスである。商品は、商品の一覧のカードで、森びとを選んだセクションは、店のカード(売っているものやサービスの画像)で示す。
// どのセクションも、写真の比率とカードの幅を同じにする(セクションごとに、画像の大きさが変わらないようにするため)。
// 出すのは8件までで、それより多いときは、「もっと見る」で、すべてを並べたページに移る。
// 一度に見える枚数は、スマートフォンの幅で2枚弱、タブレットの幅で3枚と少し、パソコンの幅で4枚と少し(右端のカードを少し見せて、続きがあることを示す)。
// 「新しい商品」の並び(home-view.tsx)も、同じ幅にする。
export const HOME_CARD_ITEM_CLASS = "w-[56%] tablet:w-[30%] pc:w-[22%]";

export function HomeSection({
  section,
  // 最初に見える画像を、先に読み込む数(ページの最初に見える画像。LCP)。
  preloadCount = 0,
}: {
  section: HomeSectionData;
  preloadCount?: number;
}) {
  const headingId = `home-section-${section.sectionId}`;
  const shown =
    section.kind === "product" ? section.products.length : section.shops.length;
  return (
    <section
      aria-labelledby={headingId}
      className="mx-auto flex w-full max-w-content flex-col gap-4 px-4 pt-8 tablet:px-6 pc:px-8 pc:pt-12"
    >
      <div className="flex flex-col gap-1">
        <h2 id={headingId} className="font-heading text-heading pc:text-title">
          {section.heading}
        </h2>
        {section.note ? (
          <p className="text-card font-bold text-brand-dark">{section.note}</p>
        ) : null}
      </div>
      <CardRow label={section.heading} itemClass={HOME_CARD_ITEM_CLASS}>
        {section.kind === "product"
          ? section.products.map((product, index) => (
              <ProductCard
                key={product.productId}
                product={product}
                showSeller
                preload={index < preloadCount}
              />
            ))
          : section.shops.map((shop, index) => (
              <ShopCard
                key={shop.producerId}
                shop={shop}
                preload={index < preloadCount}
              />
            ))}
      </CardRow>
      {section.total > shown ? (
        <p className="flex justify-center pt-2">
          <Link
            href={homeSectionPath(section.sectionId)}
            aria-label={`「${section.heading}」をもっと見る`}
            className={buttonClass({ variant: "outline" })}
          >
            もっと見る
          </Link>
        </p>
      ) : null}
    </section>
  );
}
