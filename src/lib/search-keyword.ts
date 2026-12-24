// 検索の言葉を整える(Issue #442。FR-297)。画面(検索の欄、検索の結果のページ)が使う。どのモジュールのデータも持たない。
// 上限は、データベースの関数(private.search_terms)と同じである。データベースは、上限を超える言葉に、何も返さない。
// ここでも確かめるのは、上限を超えたことを、画面で伝えるためである。

// 検索の言葉の全体の長さの上限(空白を含む文字数)。
export const SEARCH_KEYWORD_MAX_LENGTH = 50;
// 空白で区切った言葉の数の上限。
export const SEARCH_TERMS_MAX = 5;

export type SearchKeyword =
  // 検索できる言葉。keyword は、前後の空白を除き、続いた空白(全角の空白、タブ、改行を含む)を、半角の空白1つにしたもの。
  | { kind: "ok"; keyword: string }
  // 言葉がない(空、空白だけ、値がない、値が2つ以上ある)。
  | { kind: "empty" }
  // 全体が50文字を超える。
  | { kind: "tooLong" }
  // 区切った言葉が5つを超える。
  | { kind: "tooManyTerms" };

// URL のパラメーター(q)の値から、検索の言葉を読む。
export function readSearchKeyword(
  value: string | string[] | undefined,
): SearchKeyword {
  if (typeof value !== "string") {
    return { kind: "empty" };
  }
  const terms = value.split(/\s+/u).filter((term) => term !== "");
  if (terms.length === 0) {
    return { kind: "empty" };
  }
  const keyword = terms.join(" ");
  // 文字数は、データベース(char_length)と同じく、符号位置で数える(絵文字などを、2文字と数えないため)。
  if (Array.from(keyword).length > SEARCH_KEYWORD_MAX_LENGTH) {
    return { kind: "tooLong" };
  }
  if (terms.length > SEARCH_TERMS_MAX) {
    return { kind: "tooManyTerms" };
  }
  return { kind: "ok", keyword };
}
