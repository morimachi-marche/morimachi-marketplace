import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { SiteTabs } from "@/components/site-tabs";
import {
  listPublicProducts,
  PUBLIC_PRODUCTS_PAGE_SIZE,
} from "@/modules/product";

import { productListPath } from "./paths";
import { toProductCards } from "./product-cards";
import { ProductListView } from "./product-list-view";

// 商品の一覧(SCR-008)。だれでも開ける(FR-031)。公開した商品を、今買える商品を先に、販売停止中と在庫切れの商品を後ろに並べる。
// 下書き、森びとが非公開にした商品、役割が外れた森びとの商品は、出ない(FR-163、FR-311、FR-325)。
// ページは、求めのたびにサーバーで作る(OPS-001)。
export const metadata: Metadata = { title: "すべての商品" };

export default function ProductsPage({ searchParams }: PageProps<"/products">) {
  return (
    <>
      {/* タブは、商品を読み終える前に出す(Suspense の外に置く) */}
      <SiteTabs current="products" />
      <Suspense>
        <Products searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Products({
  searchParams,
}: Pick<PageProps<"/products">, "searchParams">) {
  const page = readPage((await searchParams).page);
  if (page === null) {
    redirect(productListPath());
  }
  const listed = await listPublicProducts({
    limit: PUBLIC_PRODUCTS_PAGE_SIZE,
    offset: (page - 1) * PUBLIC_PRODUCTS_PAGE_SIZE,
  });
  const pageCount = Math.max(
    1,
    Math.ceil(listed.total / PUBLIC_PRODUCTS_PAGE_SIZE),
  );
  if (page > pageCount) {
    // 商品が減って、開いたページがなくなったときは、最後のページを開き直す。
    redirect(productListPath(pageCount));
  }
  return (
    <ProductListView
      products={await toProductCards(listed.products)}
      total={listed.total}
      page={page}
      pageCount={pageCount}
    />
  );
}

// ページの番号を読む。ないときは1ページ目。番号の形でない値と、大きすぎる値は null を返す(1ページ目を開き直す)。
function readPage(value: string | string[] | undefined): number | null {
  if (value === undefined) {
    return 1;
  }
  if (typeof value !== "string" || !/^[1-9][0-9]{0,5}$/.test(value)) {
    return null;
  }
  return Number(value);
}
