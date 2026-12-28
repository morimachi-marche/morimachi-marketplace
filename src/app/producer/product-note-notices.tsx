import Link from "next/link";

import type { OwnNotedProduct } from "@/modules/product";

import { productEditPath } from "./products/state";

// お知らせのページに示す、森町マルシェから気づいた点が届いている商品(Issue #466)。
// 1件につき1行で、商品の名前だけを示す。行を押すと、内容を示している、商品を編集する画面へ移る。
// 内容は、ここには出さない(お知らせのページを、長い文で埋めないため)。届いていないときは、何も示さない。
export function ProductNoteNotices({
  products,
}: {
  products: OwnNotedProduct[];
}) {
  if (products.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="product-notes-heading" className="mt-6">
      <h2 id="product-notes-heading" className="font-bold">
        商品について、森町マルシェから気づいた点が届いています
      </h2>
      <ul
        aria-label="気づいた点が届いている商品"
        className="mt-2 overflow-hidden rounded-card border border-border"
      >
        {products.map((product) => (
          <li
            key={product.productId}
            className="border-b border-border last:border-b-0"
          >
            <Link
              href={productEditPath(product.productId)}
              className="flex min-h-14 items-center gap-3 px-4 py-2 text-text no-underline hover:bg-brand-surface"
            >
              <span className="min-w-0 flex-1 break-words">
                {product.name ?? "名前のない商品"}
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
        ))}
      </ul>
    </section>
  );
}
