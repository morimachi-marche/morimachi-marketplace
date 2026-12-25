import { connection } from "next/server";
import { Suspense } from "react";

import { SiteTabs } from "@/components/site-tabs";
import {
  homeCarouselPhotoUrl,
  listPublicHomeCarouselSlides,
  listPublicHomeSections,
} from "@/modules/admin";
import { listPublicProducts } from "@/modules/product";

import { HomeView } from "./home-view";
import { toProductCards } from "./products/product-cards";
import { toHomeSectionData } from "./sections/home-section-data";

// トップページ(SCR-061)。管理者が登録したカルーセル(Issue #448)、管理者が選んだセクション(Issue #436)、「新しい商品」と、
// 商品の一覧への入口を置く。新しい森びとの記事は Issue #449 で足す。
// カルーセル、セクション、商品は、求めのたびに読む(OPS-001)。

// 「新しい商品」に並べる数(セクションと同じ。1段で、横に送って見る)。
const NEW_PRODUCTS_COUNT = 8;

export default function Home() {
  return (
    <>
      {/* タブは、商品を読み終える前に出す(Suspense の外に置く) */}
      <SiteTabs current="home" />
      <Suspense>
        <HomeContent />
      </Suspense>
    </>
  );
}

async function HomeContent() {
  // ビルドのときにセクションと商品を読んでページを作らず、求めのたびに読むことを示す。
  await connection();
  const [slides, sections, listed] = await Promise.all([
    listPublicHomeCarouselSlides(),
    listPublicHomeSections(),
    listPublicProducts({ limit: NEW_PRODUCTS_COUNT }),
  ]);
  const [sectionData, products] = await Promise.all([
    Promise.all(sections.map(toHomeSectionData)),
    toProductCards(listed.products),
  ]);
  return (
    <HomeView
      slides={slides.map((slide) => ({
        slideId: slide.slideId,
        photoUrl: homeCarouselPhotoUrl(slide.photoPath),
        heading: slide.heading,
        note: slide.note,
        href: slide.linkPath,
      }))}
      sections={sectionData}
      products={products}
    />
  );
}
