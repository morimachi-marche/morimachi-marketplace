import { Breadcrumb } from "@/components/breadcrumb";
import { PageNav } from "@/components/page-nav";

import { producerListPath } from "./paths";
import { type ProducerCardData, ProducerGrid } from "./producer-card";

// 森びとの一覧(SCR-063)の中身。ページ(page.tsx)が読んだ値を受け取って示すだけにする(作業環境で、データベースなしに画面を確かめるため)。
// 検索の欄は、検索を作る作業で足す。
export function ProducerListView({
  producers,
  total,
  page,
  pageCount,
}: {
  producers: readonly ProducerCardData[];
  total: number;
  page: number;
  pageCount: number;
}) {
  return (
    <main className="flex-1 pb-12">
      <Breadcrumb
        items={[{ label: "トップ", href: "/" }, { label: "すべての森びと" }]}
      />
      <div className="mx-auto flex w-full max-w-content flex-col gap-4 px-4 pt-6 tablet:px-6 pc:px-8">
        <h1 className="font-heading text-title">すべての森びと</h1>
        {total === 0 ? (
          <p>まだ、森びとがいません。</p>
        ) : (
          <>
            <p className="text-note text-text-muted">
              {total.toLocaleString("ja-JP")}人の森びと
            </p>
            <ProducerGrid producers={producers} preloadCount={1} />
            <PageNav
              page={page}
              hrefs={Array.from({ length: pageCount }, (_, index) =>
                producerListPath(index + 1),
              )}
            />
          </>
        )}
      </div>
    </main>
  );
}
