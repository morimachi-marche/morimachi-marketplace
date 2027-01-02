import Image from "next/image";
import type { ReactNode } from "react";

import { ShareButton } from "@/components/share-button";
import { TextLink } from "@/components/text-link";
import {
  type PageArticle,
  type PageLinkField,
  type ProducerPage,
  producerPhotoUrl,
} from "@/modules/producer";

import { ProductGrid } from "../../products/product-card";
import type { ProductCardData } from "../../products/product-cards";
import type { ShopClosureTexts } from "../../shop-closure-text";
import { ArticlesSection } from "./articles-section";

// 公開している生産者のページ(SCR-010)の中身。ページ(page.tsx)が読んだ値を受け取って示すだけにする
// (作業環境で、データベースなしに画面を確かめるため)。配置は、見た目の案(Issue #371)の「森びとのページ」のとおり。
// 登録していない項目は、見出しも含めて示さない(FR-295)。
export function ProducerPageView({
  displayName,
  page,
  articles,
  closures,
  products = [],
  pageUrl,
  legalNoticePath,
  showShare = true,
}: {
  displayName: string;
  page: ProducerPage;
  // 紹介の記事(FR-291)。ページに並べる順。
  articles: PageArticle[];
  // 店の休み(Issue #509)。
  closures: ShopClosureTexts;
  // この森びとが出品している商品(FR-295)。今買える商品が先。販売停止中と在庫切れの商品には、その表示を出す(FR-299)。
  products?: readonly ProductCardData[];
  pageUrl: string;
  legalNoticePath: string;
  // 管理者が内容を確かめるための表示(公開停止や準備中のページを含む)では、「シェアする」を出さない。
  showShare?: boolean;
}) {
  return (
    <main className="flex-1 pb-12">
      <div className="mx-auto w-full max-w-content pc:px-8 pc:pt-8">
        {page.coverPhotoPath ? (
          <div className="relative aspect-cover w-full overflow-hidden bg-photo pc:aspect-cover-wide pc:rounded-card">
            <Image
              src={producerPhotoUrl(page.coverPhotoPath)}
              // 飾りの画像ではないが、中身の説明は登録していないため、だれの画像かを伝える
              alt={`${displayName}のカバー画像`}
              fill
              preload
              sizes="(min-width: 1120px) 1056px, 100vw"
              className="object-cover"
            />
          </div>
        ) : null}
        <div
          className={`relative flex flex-col items-center gap-3 px-4 tablet:px-6 pc:flex-row pc:items-end pc:gap-6 pc:px-8 ${
            page.profilePhotoPath ? "-mt-11 pc:-mt-14" : "mt-4 pc:mt-6"
          }`}
        >
          {page.profilePhotoPath ? (
            <div className="relative size-22 shrink-0 overflow-hidden rounded-full border-4 border-white bg-photo-round pc:size-34">
              <Image
                src={producerPhotoUrl(page.profilePhotoPath)}
                alt={`${displayName}のプロフィール画像`}
                fill
                sizes="(min-width: 1024px) 136px, 88px"
                className="object-cover"
              />
            </div>
          ) : null}
          <div className="min-w-0 text-center pc:flex-1 pc:pb-2 pc:text-left">
            <h1 className="font-heading text-title break-words pc:text-display">
              {displayName}
            </h1>
            {page.offerings ? (
              <p className="text-card break-words text-text-muted">
                {page.offerings}
              </p>
            ) : null}
          </div>
          {/* スマートフォンの幅では、紹介文の下に置く(下の2つ目) */}
          {showShare ? (
            <div className="hidden pc:block pc:pb-3">
              <ShareButton
                url={pageUrl}
                text={`${displayName} | 森町マルシェ`}
              />
            </div>
          ) : null}
        </div>
        <div className="flex flex-col gap-4 px-4 pt-4 tablet:px-6 pc:px-0 pc:pt-6">
          {page.introduction ? (
            <p className="max-w-prose break-words whitespace-pre-wrap">
              {page.introduction}
            </p>
          ) : null}
          {showShare ? (
            <div className="pc:hidden">
              <ShareButton
                url={pageUrl}
                text={`${displayName} | 森町マルシェ`}
                fullWidth
              />
            </div>
          ) : null}
        </div>
      </div>
      {articles.length > 0 ? (
        <ArticlesSection
          articles={articles.map((article) => ({
            id: article.id,
            heading: article.heading,
            body: article.body,
            photoUrl: producerPhotoUrl(article.photoPath),
          }))}
        />
      ) : null}
      <ShopSection page={page} closures={closures} />
      {products.length > 0 ? (
        <section
          aria-labelledby="products-heading"
          className="mx-auto flex w-full max-w-content flex-col gap-4 px-4 pt-8 tablet:px-6 pc:px-8 pc:pt-12"
        >
          <h2
            id="products-heading"
            className="font-heading text-heading pc:text-title"
          >
            この森びとの商品
          </h2>
          <ProductGrid products={products} showSeller={false} />
        </section>
      ) : null}
      <p className="mx-auto w-full max-w-content px-4 pt-6 tablet:px-6 pc:px-8">
        <TextLink
          href={legalNoticePath}
          className="inline-flex min-h-11 items-center"
        >
          特定商取引法に基づく表記
        </TextLink>
      </p>
    </main>
  );
}

const LINK_LABELS: Record<PageLinkField, string> = {
  instagram: "Instagram",
  line: "LINE",
  x: "X",
  facebook: "Facebook",
  website: "ウェブサイト",
};

// 店の情報(FR-292)と、SNS とウェブサイトのリンク(FR-293)。
function ShopSection({
  page,
  closures,
}: {
  page: ProducerPage;
  closures: ShopClosureTexts;
}) {
  const rows: { term: string; value: string; icon: ReactNode }[] = [
    { term: "所在地", value: page.shopAddress, icon: <PlaceIcon /> },
    { term: "営業時間", value: page.businessHours, icon: <ClockIcon /> },
    { term: "定休日", value: closures.weekdays, icon: <CalendarIcon /> },
    {
      term: "臨時の休み",
      value: closures.temporary.join("\n") || null,
      icon: <CalendarIcon />,
    },
  ].filter((row): row is typeof row & { value: string } => row.value !== null);
  const links = (Object.keys(LINK_LABELS) as PageLinkField[]).flatMap(
    (field) => {
      const href = page.links[field];
      return href ? [{ field, href }] : [];
    },
  );
  if (rows.length === 0 && links.length === 0) {
    return null;
  }
  return (
    <section
      aria-labelledby="shop-heading"
      className="mx-auto flex w-full max-w-content flex-col gap-4 px-4 pt-8 tablet:px-6 pc:px-8 pc:pt-12"
    >
      <h2 id="shop-heading" className="font-heading text-heading pc:text-title">
        店舗・施設の情報
      </h2>
      {rows.length > 0 ? (
        <dl className="max-w-form-wide border-t border-border">
          {rows.map(({ term, value, icon }) => (
            <div key={term} className="flex gap-3 border-b border-border py-3">
              <dt className="flex w-32 shrink-0 gap-3 font-bold">
                <span className="mt-0.5 text-brand">{icon}</span>
                {term}
              </dt>
              <dd className="min-w-0 break-words whitespace-pre-line">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {links.length > 0 ? (
        <ul aria-label="SNS とウェブサイト" className="flex flex-wrap gap-2">
          {links.map(({ field, href }) => (
            <li key={field}>
              {/* 森びとが入れた外のサイトへのリンク。検索サイトに、このサイトの推薦と受け取らせない(nofollow、ugc) */}
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer nofollow ugc"
                className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-card font-bold hover:bg-brand-surface"
              >
                {LINK_LABELS[field]}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

function PlaceIcon() {
  return (
    <Icon>
      <path d="M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z" />
      <circle cx="12" cy="10" r="2.5" />
    </Icon>
  );
}

function ClockIcon() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </Icon>
  );
}

function CalendarIcon() {
  return (
    <Icon>
      <rect x="4" y="5" width="16" height="16" rx="2" />
      <path d="M4 10h16M9 3v4M15 3v4" />
    </Icon>
  );
}
