import { connection } from "next/server";
import { Suspense } from "react";

import { listPublicProducts } from "@/modules/product";

import { HomeView } from "./home-view";
import { toProductCards } from "./products/product-cards";

// トップページ。今は、「新しい商品」と、商品の一覧への入口だけを置く(Issue #432)。
// 見た目の案(Issue #371)の残り(写真と言葉、「森びとをさがす」、「森びとの記事」)は、森びとの一覧を作る作業で足す。
// 商品は、求めのたびに読む(OPS-001)。

// 「新しい商品」に並べる数(スマートフォンの幅で2列2行、パソコンの幅で4列1行)。
const NEW_PRODUCTS_COUNT = 4;

export default function Home() {
  return (
    <Suspense>
      <NewProducts />
    </Suspense>
  );
}

async function NewProducts() {
  // ビルドのときに商品を読んでページを作らず、求めのたびに読むことを示す。
  await connection();
  const listed = await listPublicProducts({ limit: NEW_PRODUCTS_COUNT });
  return <HomeView products={await toProductCards(listed.products)} />;
}
