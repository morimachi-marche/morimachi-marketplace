import { Breadcrumb } from "@/components/breadcrumb";
import { PageNav } from "@/components/page-nav";

import { productListPath } from "./paths";
import { ProductGrid } from "./product-card";
import type { ProductCardData } from "./product-cards";

// 商品の一覧(SCR-008)の中身。ページ(page.tsx)が読んだ値を受け取って示すだけにする(作業環境で、データベースなしに画面を確かめるため)。
// 配置は、見た目の案(Issue #371)の「商品の一覧」のとおり。件数付きの「商品」「森びと」の切り替えは、検索の結果のページ(SCR-064)に置く。
export function ProductListView({
  products,
  total,
  page,
  pageCount,
}: {
  products: readonly ProductCardData[];
  total: number;
  page: number;
  pageCount: number;
}) {
  return (
    <main className="flex-1 pb-12">
      <Breadcrumb
        items={[{ label: "トップ", href: "/" }, { label: "すべての商品" }]}
      />
      <div className="mx-auto flex w-full max-w-content flex-col gap-4 px-4 pt-6 tablet:px-6 pc:px-8">
        <h1 className="font-heading text-title">すべての商品</h1>
        {total === 0 ? (
          <p>まだ、商品がありません。</p>
        ) : (
          <>
            <p className="text-note text-text-muted">
              {total.toLocaleString("ja-JP")}件の商品
            </p>
            <ProductGrid products={products} preloadCount={2} />
            <PageNav
              page={page}
              hrefs={Array.from({ length: pageCount }, (_, index) =>
                productListPath(index + 1),
              )}
            />
          </>
        )}
      </div>
    </main>
  );
}
