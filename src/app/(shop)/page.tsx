import { connection } from "next/server";
import { Suspense } from "react";

import { SiteTabs } from "@/components/site-tabs";
import { listPublicProducts } from "@/modules/product";

import { HomeView } from "./home-view";
import { toProductCards } from "./products/product-cards";

// トップページ。今は、「新しい商品」と、商品の一覧への入口だけを置く(Issue #432)。
// カルーセル、管理者が選ぶセクション、森びとの記事は、Issue #436 で足す。
// 商品は、求めのたびに読む(OPS-001)。

// 「新しい商品」に並べる数(スマートフォンの幅で2列2行、パソコンの幅で4列1行)。
const NEW_PRODUCTS_COUNT = 4;

export default function Home() {
  return (
    <>
      {/* タブは、商品を読み終える前に出す(Suspense の外に置く) */}
      <SiteTabs current="home" />
      <Suspense>
        <NewProducts />
      </Suspense>
    </>
  );
}

async function NewProducts() {
  // ビルドのときに商品を読んでページを作らず、求めのたびに読むことを示す。
  await connection();
  const listed = await listPublicProducts({ limit: NEW_PRODUCTS_COUNT });
  return <HomeView products={await toProductCards(listed.products)} />;
}
