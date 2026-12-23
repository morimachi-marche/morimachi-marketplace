import Link from "next/link";

import { buttonClass } from "@/components/button";

import { productListPath } from "./products/paths";
import { ProductGrid } from "./products/product-card";
import type { ProductCardData } from "./products/product-cards";

// トップページの中身。読んだ値を受け取って示すだけにする(作業環境で、データベースなしに画面を確かめるため)。
export function HomeView({
  products,
}: {
  products: readonly ProductCardData[];
}) {
  return (
    <main className="flex-1 pb-12">
      <h1 className="sr-only">森町マルシェ</h1>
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
            <ProductGrid products={products} preloadCount={2} />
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
