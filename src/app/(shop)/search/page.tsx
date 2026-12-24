import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import {
  readSearchKeyword,
  SEARCH_KEYWORD_MAX_LENGTH,
  SEARCH_TERMS_MAX,
} from "@/lib/search-keyword";
import {
  producerPhotoUrl,
  PUBLIC_PRODUCERS_PAGE_SIZE,
  searchPublicProducers,
} from "@/modules/producer";
import {
  PUBLIC_PRODUCTS_PAGE_SIZE,
  searchPublicProducts,
} from "@/modules/product";

import { toProductCards } from "../products/product-cards";
import { searchPath, type SearchTab } from "./paths";
import { SearchMessageView, SearchResultView } from "./search-result-view";

// 検索の結果(SCR-064)。だれでも開ける(FR-297)。商品の一覧に出ている商品と、森びとの一覧に出ている森びとを、言葉で探し、
// 件数付きのタブ「商品」「森びと」で分けて示す(FR-298)。
// 最初に開くタブは、商品が1件でもあれば「商品」、商品が0件で森びとが見つかったときだけ「森びと」にする
// (言葉だけでは、商品を探しているのか、森びとを探しているのかを決められないため)。タブを押したあとは、押したタブを開く。
// ページは、求めのたびにサーバーで作る(OPS-001)。検索の結果は、検索サイトに載せない。
export const metadata: Metadata = {
  title: "検索",
  robots: { index: false, follow: true },
};

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <Suspense>
      <Search searchParams={searchParams} />
    </Suspense>
  );
}

async function Search({
  searchParams,
}: Pick<PageProps<"/search">, "searchParams">) {
  const params = await searchParams;
  const read = readSearchKeyword(params.q);
  if (read.kind === "empty") {
    return <SearchMessageView message="探す言葉を入れてください。" />;
  }
  if (read.kind === "tooLong") {
    return (
      <SearchMessageView
        message={`探す言葉は、${SEARCH_KEYWORD_MAX_LENGTH}文字までにしてください。`}
      />
    );
  }
  if (read.kind === "tooManyTerms") {
    return (
      <SearchMessageView
        message={`空白で区切る言葉は、${SEARCH_TERMS_MAX}つまでにしてください。`}
      />
    );
  }
  const { keyword } = read;
  const requestedTab = readTab(params.tab);
  const page = readPage(params.page);
  if (
    requestedTab === null ||
    page === null ||
    (requestedTab === undefined && page > 1)
  ) {
    // タブとページの番号が、決まった形でないときは、その言葉の最初のページを開き直す。
    // タブのない URL は、結果から開くタブを決めるため、2ページ目からを指せない(ページ送りのリンクは、タブを付けている)。
    redirect(searchPath(keyword));
  }

  // 開くタブの分は、そのページの件数を読む。開かないタブの分は、件数だけが要るため、1件だけ読む。
  // タブが決まっていないときは、どちらを開くかが結果で決まるため、両方の最初のページを読む。
  const [productsFound, producersFound] = await Promise.all([
    searchPublicProducts(
      requestedTab === "producers"
        ? { keyword, limit: 1 }
        : {
            keyword,
            limit: PUBLIC_PRODUCTS_PAGE_SIZE,
            offset: (page - 1) * PUBLIC_PRODUCTS_PAGE_SIZE,
          },
    ),
    searchPublicProducers(
      requestedTab === "products"
        ? { keyword, limit: 1 }
        : {
            keyword,
            limit: PUBLIC_PRODUCERS_PAGE_SIZE,
            offset: (page - 1) * PUBLIC_PRODUCERS_PAGE_SIZE,
          },
    ),
  ]);
  const tab: SearchTab =
    requestedTab ??
    (productsFound.total === 0 && producersFound.total > 0
      ? "producers"
      : "products");
  const pageCount = Math.max(
    1,
    tab === "products"
      ? Math.ceil(productsFound.total / PUBLIC_PRODUCTS_PAGE_SIZE)
      : Math.ceil(producersFound.total / PUBLIC_PRODUCERS_PAGE_SIZE),
  );
  if (page > pageCount) {
    // 結果が減って、開いたページがなくなったときは、最後のページを開き直す。
    redirect(searchPath(keyword, tab, pageCount));
  }
  return (
    <SearchResultView
      result={{
        keyword,
        tab,
        productTotal: productsFound.total,
        producerTotal: producersFound.total,
        products:
          tab === "products"
            ? await toProductCards(productsFound.products)
            : [],
        producers:
          tab === "producers"
            ? producersFound.producers.map((producer) => ({
                producerId: producer.producerId,
                displayName: producer.displayName,
                offerings: producer.offerings,
                introductionHead: producer.introductionHead,
                photoUrl: producerPhotoUrl(producer.profilePhotoPath),
              }))
            : [],
        page,
        pageCount,
      }}
    />
  );
}

// タブを読む。ないときは undefined(結果から決める)。決まった値でないときは null を返す。
function readTab(
  value: string | string[] | undefined,
): SearchTab | undefined | null {
  if (value === undefined) {
    return undefined;
  }
  return value === "products" || value === "producers" ? value : null;
}

// ページの番号を読む。ないときは1ページ目。番号の形でない値と、大きすぎる値は null を返す。
function readPage(value: string | string[] | undefined): number | null {
  if (value === undefined) {
    return 1;
  }
  if (typeof value !== "string" || !/^[1-9][0-9]{0,5}$/.test(value)) {
    return null;
  }
  return Number(value);
}
