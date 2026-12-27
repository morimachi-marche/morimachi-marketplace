import Image from "next/image";
import Link from "next/link";

import { buttonClass } from "@/components/button";
import { INPUT_CLASS } from "@/components/field";
import { Notice } from "@/components/notice";
import { PageNav } from "@/components/page-nav";
import { StatusBadge, type StatusBadgeKind } from "@/components/status-badge";
import { BackLink, TextLink } from "@/components/text-link";
import type { AdminProductSummary } from "@/modules/product";

import {
  ADMIN_PRODUCTS_PATH,
  adminProductPath,
  adminProductsPath,
} from "./state";

const dateTimeFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  dateStyle: "medium",
  timeStyle: "short",
});

export function formatAdminDateTime(value: string): string {
  return dateTimeFormat.format(new Date(value));
}

// 商品が、お客さんにどう見えているかを示す札。
// 公開停止(管理者が止めた)を先に示す。保管中は、森びとが自分で下げた商品である。
export function adminProductBadge(product: {
  hiddenAt: string | null;
  status: "published" | "archived";
  producerRemoved: boolean;
  salesStopped: boolean;
  stock: number;
}): { kind: StatusBadgeKind; label: string } {
  if (product.hiddenAt) {
    return { kind: "stopped", label: "公開停止" };
  }
  if (product.producerRemoved) {
    return { kind: "archived", label: "役割が外れた森びとの商品" };
  }
  if (product.status === "archived") {
    return { kind: "archived", label: "保管中" };
  }
  if (product.salesStopped) {
    return { kind: "soldOut", label: "販売停止中" };
  }
  if (product.stock === 0) {
    return { kind: "soldOut", label: "在庫切れ" };
  }
  return { kind: "selling", label: "販売中" };
}

// 管理者の「商品」のページ(SCR-049)の中身。ページ(page.tsx)が読んだ値を受け取って示すだけにする
// (作業環境で、ログインなしに画面を確かめるため)。
// 上に、管理者が公開停止にしている商品を並べる。森びとが修正した商品を、放置せずに確かめて解除するためである。
// 下に、商品をさがす欄と、その結果を並べる。苦情を受けた商品に、名前か、商品ページのアドレスで、すぐたどり着くためである。
// 商品の並びは、言葉を入れてさがしたときと、森びとの詳細から移ってきたときだけ出す。開いたときに、問題のない商品を並べると、
// 対応が要る商品が目立たなくなるためである。
export function AdminProductListView({
  hidden,
  products,
  total,
  page,
  pageCount,
  keyword,
  keywordError,
  producer,
  photoUrl,
}: {
  // 管理者が公開停止にしている商品(公開停止にした日時の新しい順)。
  hidden: AdminProductSummary[];
  // さがした結果の、このページの商品と、全体の件数。
  products: AdminProductSummary[];
  total: number;
  page: number;
  pageCount: number;
  // さがす欄に入れた言葉。入れていないときは空。
  keyword: string;
  // 言葉が長すぎる、多すぎるときの文。
  keywordError: string | null;
  // 森びとの詳細から移ってきたときの、その森びと。
  producer: { id: string; name: string } | null;
  photoUrl: (path: string) => string;
}) {
  const hrefs = Array.from({ length: pageCount }, (_, index) =>
    adminProductsPath({
      keyword,
      producerId: producer?.id,
      page: index + 1,
    }),
  );
  return (
    <>
      <h1 className="font-heading text-title">商品</h1>
      <p className="mt-4">
        <BackLink href="/admin">管理者の画面に戻る</BackLink>
      </p>

      <section aria-labelledby="hidden-heading" className="mt-8">
        <h2 id="hidden-heading" className="font-heading text-heading">
          公開停止にしている商品
        </h2>
        {hidden.length === 0 ? (
          <p className="mt-4">公開停止にしている商品はありません。</p>
        ) : (
          <>
            <p className="mt-4">
              森びとが内容を修正したら、確かめてから、公開停止を解除してください。
            </p>
            <ul aria-label="公開停止にしている商品" className="mt-4 space-y-3">
              {hidden.map((product) => (
                <li
                  key={product.productId}
                  className="rounded-card border border-border p-3"
                >
                  <ProductRow product={product} photoUrl={photoUrl} />
                  {product.editedAt ? (
                    <Notice kind="info" role="note" className="mt-3">
                      森びとが、公開停止のあとに編集しました(
                      {formatAdminDateTime(product.editedAt)})
                    </Notice>
                  ) : null}
                  <dl className="mt-3 space-y-2">
                    <div>
                      <dt className="text-note text-text-muted">
                        公開停止にした日時
                      </dt>
                      <dd>
                        {product.hiddenAt
                          ? formatAdminDateTime(product.hiddenAt)
                          : ""}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-note text-text-muted">理由</dt>
                      <dd className="break-all whitespace-pre-wrap">
                        {product.hiddenReason ?? ""}
                      </dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section aria-labelledby="search-heading" className="mt-10">
        <h2 id="search-heading" className="font-heading text-heading">
          商品をさがす
        </h2>
        <form
          action={ADMIN_PRODUCTS_PATH}
          method="get"
          role="search"
          className="mt-4 flex flex-col gap-2"
        >
          {producer ? (
            <input type="hidden" name="producer" value={producer.id} />
          ) : null}
          <label htmlFor="admin-product-search" className="font-bold">
            商品の名前か、商品ページのアドレス
          </label>
          <p
            id="admin-product-search-hint"
            className="text-note text-text-muted"
          >
            お客さんから知らされた商品ページのアドレスを、そのまま貼り付けると、その商品が開きます。
          </p>
          <input
            id="admin-product-search"
            name="q"
            type="search"
            defaultValue={keyword}
            aria-describedby="admin-product-search-hint"
            className={INPUT_CLASS}
          />
          {keywordError ? (
            <p role="alert" className="text-note text-error">
              {keywordError}
            </p>
          ) : null}
          <button type="submit" className={buttonClass({ fullWidth: true })}>
            さがす
          </button>
        </form>

        {producer ? (
          <p className="mt-6">
            森びと「{producer.name}」の商品だけを表示しています。{" "}
            <TextLink href={adminProductsPath({ keyword })}>
              すべての森びとの商品を表示する
            </TextLink>
          </p>
        ) : null}

        {!keyword && !producer ? null : total === 0 ? (
          <p className="mt-6">
            {keyword
              ? `「${keyword}」に合う商品は、見つかりませんでした。`
              : "この森びとが公開した商品は、まだありません。"}
          </p>
        ) : (
          <>
            <p className="mt-6 text-note text-text-muted">
              {keyword ? `「${keyword}」に合う商品: ` : ""}全{total}件
            </p>
            <ul aria-label="商品" className="mt-2 border-t border-border">
              {products.map((product) => (
                <li
                  key={product.productId}
                  className="border-b border-border py-3"
                >
                  <ProductRow product={product} photoUrl={photoUrl} />
                </li>
              ))}
            </ul>
            <PageNav page={page} hrefs={hrefs} />
          </>
        )}
      </section>
    </>
  );
}

// 商品の1件。行の全体を押すと、商品の詳細(公開停止にする、解除する操作の入口)へ移る。
function ProductRow({
  product,
  photoUrl,
}: {
  product: AdminProductSummary;
  photoUrl: (path: string) => string;
}) {
  const badge = adminProductBadge(product);
  return (
    <Link
      href={adminProductPath(product.productId)}
      className="flex items-center gap-3 text-text no-underline"
    >
      {/* 名前がすぐ横にあるため、写真は飾りとして扱い、読み上げない */}
      <div className="relative aspect-photo w-18 shrink-0 overflow-hidden rounded-input bg-photo">
        {product.photoPath ? (
          <Image
            src={photoUrl(product.photoPath)}
            alt=""
            fill
            sizes="72px"
            className="object-cover"
          />
        ) : null}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-body font-bold break-words">{product.name}</p>
        <p className="text-note break-words text-text-muted">
          森びと: {product.producerName ?? "(表示名は、まだありません)"}
        </p>
        <div>
          <StatusBadge kind={badge.kind}>{badge.label}</StatusBadge>
        </div>
      </div>
      <ChevronIcon />
    </Link>
  );
}

function ChevronIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0 text-text-muted"
    >
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}
