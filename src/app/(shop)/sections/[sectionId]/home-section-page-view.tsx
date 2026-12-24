import { Breadcrumb } from "@/components/breadcrumb";

import { ProducerGrid } from "../../producers/producer-card";
import { ProductGrid } from "../../products/product-card";
import type { HomeSectionData } from "../home-section-data";

// セクションのすべてを並べるページの中身(トップページのセクションの「もっと見る」の先)。
// ページ(page.tsx)が読んだ値を受け取って示すだけにする(作業環境で、データベースなしに画面を確かめるため)。
// カードの並びは、商品の一覧、森びとの一覧と同じにする。1つのセクションは24件までのため、ページは分けない。
export function HomeSectionPageView({ section }: { section: HomeSectionData }) {
  return (
    <main className="flex-1 pb-12">
      <Breadcrumb
        items={[{ label: "トップ", href: "/" }, { label: section.heading }]}
      />
      <div className="mx-auto flex w-full max-w-content flex-col gap-4 px-4 pt-6 tablet:px-6 pc:px-8">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-title">{section.heading}</h1>
          {section.note ? (
            <p className="text-card font-bold text-brand-dark">
              {section.note}
            </p>
          ) : null}
        </div>
        {section.kind === "product" ? (
          <ProductGrid products={section.products} preloadCount={2} />
        ) : (
          <ProducerGrid producers={section.producers} preloadCount={1} />
        )}
      </div>
    </main>
  );
}
