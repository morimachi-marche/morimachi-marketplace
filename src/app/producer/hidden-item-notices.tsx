import Link from "next/link";

import { productEditPath } from "./products/state";
import { PROFILE_PATH } from "./profile/state";

// お知らせのページに示す、森町マルシェが公開停止にしている商品と、森びとのページ(Issue #478)。
// 商品とページごとに1行で、名前だけを示す(公開停止が複数あっても、1行)。行を押すと、理由を示している、編集の画面へ移る。
// 名前の上に、その画面がメニューのどこにあるかを、メニューの項目の名前で示す(メニューをたどる順に読めるように。
// 森びとが、あとで自分でも開けるようにするためである)。
// ページの名前は、森びとの情報の画面の見出し「森びとのページ」と同じにする。
// 理由は、ここには出さない(お知らせのページを、長い文で埋めないため)。公開停止がすべて解除されると、行は消える。
export function HiddenItemNotices({
  products,
  pageHidden,
}: {
  products: { productId: string; name: string | null }[];
  pageHidden: boolean;
}) {
  if (products.length === 0 && !pageHidden) {
    return null;
  }
  return (
    <section aria-labelledby="hidden-items-heading" className="mt-6">
      <h2 id="hidden-items-heading" className="font-bold">
        森町マルシェが、公開停止にしています
      </h2>
      <p className="mt-1 text-note text-text-muted">
        押すと、理由を確かめて、修正できます。
      </p>
      <ul
        aria-label="公開停止の商品とページ"
        className="mt-2 overflow-hidden rounded-card border border-border"
      >
        {pageHidden ? (
          <Row
            href={PROFILE_PATH}
            name="森びとのページ"
            where="基本設定 > 森びとの情報"
          />
        ) : null}
        {products.map((product) => (
          <Row
            key={product.productId}
            href={productEditPath(product.productId)}
            name={product.name ?? "名前のない商品"}
            where="商品管理"
          />
        ))}
      </ul>
    </section>
  );
}

function Row({
  href,
  name,
  where,
}: {
  href: string;
  name: string;
  // 開く先の画面が、メニューのどこにあるか。
  where: string;
}) {
  return (
    <li className="border-b border-border last:border-b-0">
      <Link
        href={href}
        className="flex min-h-14 items-center gap-3 px-4 py-2 text-text no-underline hover:bg-brand-surface"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-note text-text-muted">{where}</span>
          <span className="block break-words">{name}</span>
        </span>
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
      </Link>
    </li>
  );
}
