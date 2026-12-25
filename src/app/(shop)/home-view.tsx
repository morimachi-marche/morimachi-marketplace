import Link from "next/link";

import { buttonClass } from "@/components/button";
import { CardRow } from "@/components/card-row";

import { HomeCarousel, type HomeCarouselSlideData } from "./home-carousel";
import { HOME_CARD_ITEM_CLASS, HomeSection } from "./home-section";
import { productListPath } from "./products/paths";
import { ProductCard } from "./products/product-card";
import type { ProductCardData } from "./products/product-cards";
import type { HomeSectionData } from "./sections/home-section-data";

// トップページの中身。読んだ値を受け取って示すだけにする(作業環境で、データベースなしに画面を確かめるため)。
// 上から、管理者が登録したカルーセル、管理者が選んだセクション(管理者が決めた順)、「新しい商品」の順に置く。
// カルーセルは、登録が1枚もないときは出さない。
// 「新しい商品」は、公開した日時の新しい商品が、自動で並ぶ(管理者は選ばない)。並べ方は、セクションと同じ、1段で横に送る形にする
// (同じページの中で、並べ方を2種類にしないため)。
export function HomeView({
  slides,
  sections,
  products,
}: {
  slides: readonly HomeCarouselSlideData[];
  sections: readonly HomeSectionData[];
  products: readonly ProductCardData[];
}) {
  return (
    <main className="flex-1 pb-12">
      <h1 className="sr-only">森町マルシェ</h1>
      <HomeCarousel slides={slides} />
      {sections.map((section, index) => (
        <HomeSection
          key={section.sectionId}
          section={section}
          // カルーセルがないときに、ページの最初に見えるのは、最初のセクションの、左の2枚である。
          preloadCount={slides.length === 0 && index === 0 ? 2 : 0}
        />
      ))}
      <section
        aria-labelledby="new-products-heading"
        className="mx-auto flex w-full max-w-content flex-col gap-4 px-4 pt-8 tablet:px-6 pc:px-8 pc:pt-12"
      >
        <h2
          id="new-products-heading"
          className="font-heading text-heading pc:text-title"
        >
          新しい商品
        </h2>
        {products.length > 0 ? (
          <>
            <CardRow label="新しい商品" itemClass={HOME_CARD_ITEM_CLASS}>
              {products.map((product, index) => (
                <ProductCard
                  key={product.productId}
                  product={product}
                  showSeller
                  // カルーセルかセクションがあるときは、「新しい商品」は、ページの最初には見えない。
                  preload={
                    slides.length === 0 && sections.length === 0 && index < 2
                  }
                />
              ))}
            </CardRow>
            <p className="flex justify-center pt-2">
              <Link
                href={productListPath()}
                className={buttonClass({ variant: "outline" })}
              >
                すべての商品を見る
              </Link>
            </p>
          </>
        ) : (
          <p>まだ、商品がありません。</p>
        )}
      </section>
    </main>
  );
}
