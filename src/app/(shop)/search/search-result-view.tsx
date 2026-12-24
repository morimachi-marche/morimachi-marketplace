import Link from "next/link";

import { Breadcrumb } from "@/components/breadcrumb";
import { PageNav } from "@/components/page-nav";
import { TextLink } from "@/components/text-link";

import { producerListPath } from "../producers/paths";
import {
  type ProducerCardData,
  ProducerGrid,
} from "../producers/producer-card";
import { productListPath } from "../products/paths";
import { ProductGrid } from "../products/product-card";
import type { ProductCardData } from "../products/product-cards";
import { searchPath, type SearchTab } from "./paths";

// 検索の結果のページ(SCR-064)の中身。ページ(page.tsx)が読んだ値を受け取って示すだけにする(作業環境で、データベースなしに画面を確かめるため)。
// 見出しの下に、件数付きのタブ「商品」「森びと」を置き、開いているタブの結果を、一覧と同じカードで並べる(FR-298)。
// 配置は、見た目の案(Issue #371)の「商品の一覧」の、見出しの下のタブのとおり。

export type SearchResult = {
  keyword: string;
  tab: SearchTab;
  productTotal: number;
  producerTotal: number;
  // 開いているタブの結果。開いていないタブの分は、空でよい。
  products: readonly ProductCardData[];
  producers: readonly ProducerCardData[];
  page: number;
  pageCount: number;
};

export function SearchResultView({ result }: { result: SearchResult }) {
  const { keyword, tab, productTotal, producerTotal } = result;
  const total = tab === "products" ? productTotal : producerTotal;
  return (
    <SearchFrame heading={`「${keyword}」の検索結果`}>
      <nav aria-label="検索の結果の切り替え" className="border-b border-border">
        <ul className="grid grid-cols-2 tablet:max-w-form">
          <TabLink
            href={searchPath(keyword, "products")}
            current={tab === "products"}
            label="商品"
            count={`${productTotal.toLocaleString("ja-JP")}件`}
          />
          <TabLink
            href={searchPath(keyword, "producers")}
            current={tab === "producers"}
            label="森びと"
            count={`${producerTotal.toLocaleString("ja-JP")}人`}
          />
        </ul>
      </nav>
      {total === 0 ? (
        <NotFoundMessage
          message={
            productTotal + producerTotal === 0
              ? `「${keyword}」に合う商品と森びとは、見つかりませんでした。`
              : tab === "products"
                ? `「${keyword}」に合う商品は、見つかりませんでした。`
                : `「${keyword}」に合う森びとは、見つかりませんでした。`
          }
        />
      ) : (
        <>
          {tab === "products" ? (
            <ProductGrid products={result.products} preloadCount={2} />
          ) : (
            <ProducerGrid producers={result.producers} preloadCount={1} />
          )}
          <PageNav
            page={result.page}
            hrefs={Array.from({ length: result.pageCount }, (_, index) =>
              searchPath(keyword, tab, index + 1),
            )}
          />
        </>
      )}
    </SearchFrame>
  );
}

// 検索できない言葉のとき(言葉がない、長すぎる、言葉が多すぎる)に示す。
export function SearchMessageView({ message }: { message: string }) {
  return (
    <SearchFrame heading="検索">
      <NotFoundMessage message={message} />
    </SearchFrame>
  );
}

function SearchFrame({
  heading,
  children,
}: {
  heading: string;
  children: React.ReactNode;
}) {
  return (
    <main className="flex-1 pb-12">
      <Breadcrumb items={[{ label: "トップ", href: "/" }, { label: "検索" }]} />
      <div className="mx-auto flex w-full max-w-content flex-col gap-4 px-4 pt-6 tablet:px-6 pc:px-8">
        {/* 長い言葉でも、画面からはみ出さないように折り返す */}
        <h1 className="font-heading text-title break-all">{heading}</h1>
        {children}
      </div>
    </main>
  );
}

function TabLink({
  href,
  current,
  label,
  count,
}: {
  href: string;
  current: boolean;
  label: string;
  count: string;
}) {
  return (
    <li className="flex">
      <Link
        href={href}
        aria-current={current ? "page" : undefined}
        className={
          "flex min-h-12 flex-1 items-center justify-center gap-1 border-b-4 text-body no-underline pc:min-h-14 " +
          (current
            ? "border-brand-light font-bold text-brand"
            : "border-transparent text-text-muted hover:text-text")
        }
      >
        {label}
        <span className="text-note">({count})</span>
      </Link>
    </li>
  );
}

function NotFoundMessage({ message }: { message: string }) {
  return (
    <div className="flex flex-col gap-4 pt-2">
      <p className="break-all">{message}</p>
      <p>別の言葉で探すか、一覧から探してください。</p>
      <ul className="flex flex-col gap-2">
        <li>
          <TextLink href={productListPath()}>すべての商品を見る</TextLink>
        </li>
        <li>
          <TextLink href={producerListPath()}>すべての森びとを見る</TextLink>
        </li>
      </ul>
    </div>
  );
}
