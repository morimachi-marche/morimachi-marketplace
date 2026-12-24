import { Suspense } from "react";

import { SEARCH_KEYWORD_MAX_LENGTH } from "@/lib/search-keyword";

import { SiteSearchInput } from "./site-search-input";

// ページの上の枠の検索の欄(Issue #442。FR-297)。言葉を入れて送ると、検索の結果のページ(/search?q=…)へ移る。
// 形は、見た目の案(Issue #371)のとおり(高さ 48px、うすい灰色の地、丸い角)。
// 画面のスクリプトが動かなくても、普通のフォームとして送れる。
// 欄の中身は、検索の結果のページを開いているときだけ、今の検索の言葉にする。今の URL は、求めのたびに変わる値のため、
// Suspense の中で読む(Next.js の Cache Components)。読み終える前は、同じ大きさの空の欄を出す(あとから出て、ほかの部品を動かさないため)。
export const SEARCH_PATH = "/search";

const INPUT_CLASS =
  "min-w-0 flex-1 bg-transparent text-body text-text outline-none placeholder:text-text-muted";

const inputProps = {
  type: "search",
  name: "q",
  required: true,
  maxLength: SEARCH_KEYWORD_MAX_LENGTH,
  enterKeyHint: "search",
  autoComplete: "off",
  "aria-label": "商品と森びとを探す",
  placeholder: "商品/森びとを探す",
  className: INPUT_CLASS,
} as const;

export function SiteSearch() {
  return (
    <form
      action={SEARCH_PATH}
      method="get"
      role="search"
      className="flex h-12 items-center gap-1 rounded-full bg-surface-muted pr-4 pl-1 has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-info"
    >
      <button
        type="submit"
        aria-label="検索する"
        className="flex size-11 shrink-0 items-center justify-center rounded-full text-text-muted hover:text-text"
      >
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
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-4-4" />
        </svg>
      </button>
      <Suspense fallback={<input {...inputProps} />}>
        <SiteSearchInput inputProps={inputProps} searchPath={SEARCH_PATH} />
      </Suspense>
    </form>
  );
}
