import type {
  ArticleField,
  ArticleInput,
  ArticleInputError,
} from "@/modules/producer";

// 紹介の記事(こだわり)の画面(SCR-039 から開く。FR-291)の URL、フォームの状態、結果の文。

export const ARTICLES_PATH = "/producer/profile/articles";
export const ARTICLE_NEW_PATH = `${ARTICLES_PATH}/new`;

export function articleEditPath(articleId: string): string {
  return `${ARTICLES_PATH}/${articleId}`;
}

// 記事の登録と更新のフォームの状態。
//   idle: まだ送っていない。
//   invalid: 保存していない。errors に、項目ごとの誤りが入る。failure は、項目に結べない理由である。
//     limit_reached: すでに上限の件数がある。rejected: データベースの決まりで断られた。
// input は、入れられた値である。誤りを返したときも、入れた値を入力欄に戻すために返す。
// 保存できたときは、記事の一覧へ移って結果を示すため、状態は返さない。
export type ArticleFormState =
  | { status: "idle" }
  | {
      status: "invalid";
      errors: Partial<Record<ArticleField, ArticleInputError>>;
      failure: "limit_reached" | "rejected" | null;
      input: ArticleInput;
    };

export const initialArticleFormState = { status: "idle" } as const;

// 欄の名前。画面の並びの順に書く(誤りの帯に、この順で並べる)。
export const ARTICLE_LABELS: Record<ArticleField, string> = {
  photoPath: "画像",
  heading: "見出し",
  body: "本文",
};

export const ARTICLE_FORM_ID = "producer-article";

export function articleErrorMessage(
  field: ArticleField,
  error: ArticleInputError,
): string {
  switch (error) {
    case "required":
      return field === "photoPath"
        ? "画像を選んでください。"
        : "入力してください。";
    case "too_long":
      return "長すぎます。短くしてください。";
    case "photo_missing":
      return "画像の保存の期限が過ぎました。もう一度、画像を選んでください。";
  }
}

// 一覧に移ったあとに、ページの上に示す結果(?result=)。
export const ARTICLE_LIST_RESULTS = {
  created: "記事を登録しました。",
  updated: "記事の変更を保存しました。",
  deleted: "記事を削除しました。",
} as const;

export type ArticleListResult = keyof typeof ARTICLE_LIST_RESULTS;

// 順を変える操作の結果。一覧は、その場で並べ直す。via は、どの操作で動かしたか(動かしたあとに、同じ操作の場所に戻るため)。
// at は、同じ結果が続いても、知らせ直すための値である。
export type MoveVia = "up" | "down" | "drag";

export type MoveArticleState =
  | { status: "idle" }
  | {
      status: "moved" | "unchanged" | "missing";
      articleId: string;
      via: MoveVia;
      at: number;
    };

export const initialMoveArticleState = { status: "idle" } as const;
