import Link from "next/link";

import { visiblePages } from "@/app/producer/products/pagination";

// ページ送り(購入者の画面)。ページが多いときは、最初と最後と、今のページの前後2つだけを示す。
// hrefs は、1ページ目から順の URL(ページの数だけ渡す)。
export function PageNav({
  page,
  hrefs,
}: {
  page: number;
  hrefs: readonly string[];
}) {
  const pageCount = hrefs.length;
  if (pageCount <= 1) {
    return null;
  }
  return (
    <nav
      aria-label="ページ"
      className="mt-6 flex flex-wrap items-center justify-center gap-2"
    >
      {page > 1 ? (
        <Link
          href={hrefs[page - 2]}
          aria-label="前のページ"
          className={LINK_CLASS}
        >
          <Chevron direction="left" />
        </Link>
      ) : null}
      {visiblePages(page, pageCount).map((item, index) =>
        item === null ? (
          <span key={`gap-${index}`} aria-hidden="true" className="px-1">
            …
          </span>
        ) : item === page ? (
          <span
            key={item}
            aria-current="page"
            className={`${ITEM_CLASS} border-brand bg-brand text-white`}
          >
            {item}
          </span>
        ) : (
          <Link key={item} href={hrefs[item - 1]} className={LINK_CLASS}>
            {item}
          </Link>
        ),
      )}
      {page < pageCount ? (
        <Link href={hrefs[page]} aria-label="次のページ" className={LINK_CLASS}>
          <Chevron direction="right" />
        </Link>
      ) : null}
    </nav>
  );
}

const ITEM_CLASS =
  "inline-flex size-11 items-center justify-center rounded-input border font-bold no-underline";
const LINK_CLASS = `${ITEM_CLASS} border-border-strong bg-white text-text`;

function Chevron({ direction }: { direction: "left" | "right" }) {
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
    >
      <path d={direction === "left" ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
    </svg>
  );
}
