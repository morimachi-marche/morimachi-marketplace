import type { SupabaseClient } from "@supabase/supabase-js";

import { normalizeNewlines } from "@/lib/newlines";
import type { Database } from "@/lib/supabase/database.types";
import { characterLength } from "@/lib/text-length";

import {
  isProducerId,
  type ProducerProfileDeps,
  type PublicProducerProfileDeps,
} from "./profile";

// 生産者のページの紹介の記事(Issue #419。FR-291)。画像、見出し、本文の組で、3つとも要る。生産者ごとに10件まで。
// 公開しているページ(FR-294)の記事だけを、だれでも読める。準備中のページの記事は、データベースの行ごとの決まりで、
// その生産者と管理者だけが読める。
// 入力の確かめは、ここと、データベースの表の決まり(check)の両方で行う(SYS-017)。長さは、2つで同じにする。
// 10件の上限は、データベースの関数が、同じ生産者の登録を1つずつ順に行わせて守る。

type Db = SupabaseClient<Database>;

export const ARTICLE_MAX_COUNT = 10;
export const ARTICLE_HEADING_MAX_LENGTH = 40;
export const ARTICLE_BODY_MAX_LENGTH = 1000;

export type PageArticle = {
  id: string;
  photoPath: string;
  heading: string;
  body: string;
};

const ARTICLE_COLUMNS = "id, photo_path, heading, body";

type ArticleRow = {
  id: string;
  photo_path: string;
  heading: string;
  body: string;
};

function toArticle(row: ArticleRow): PageArticle {
  return {
    id: row.id,
    photoPath: row.photo_path,
    heading: row.heading,
    body: row.body,
  };
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 記事の持ち主。行ごとの決まりに任せず、生産者の id でも絞る(ほかの生産者の、公開しているページの記事も読めるため)。
export type ArticleOwner = { accessToken: string; producerId: string };

// 自分の記事を、ページに並べる順に読む(生産者の画面)。
export async function listOwnArticles(
  deps: ProducerProfileDeps,
  owner: ArticleOwner,
): Promise<PageArticle[]> {
  return readArticles(
    deps.createUserClient(owner.accessToken),
    owner.producerId,
  );
}

// 公開しているページの記事を、ログインしていない人の立場で、ページに並べる順に読む(SCR-010)。
// 公開していないページの記事は、行ごとの決まりで読めないため、空で返る(FR-294、FR-163)。
export async function listPublicArticles(
  deps: PublicProducerProfileDeps,
  producerId: string,
): Promise<PageArticle[]> {
  return isProducerId(producerId)
    ? readArticles(deps.createPublicClient(), producerId)
    : [];
}

async function readArticles(
  db: Db,
  producerId: string,
): Promise<PageArticle[]> {
  const { data, error } = await db
    .from("producer_page_articles")
    .select(ARTICLE_COLUMNS)
    .eq("producer_id", producerId)
    .order("sort_order", { ascending: true });
  if (error) {
    throw error;
  }
  return data.map(toArticle);
}

// 自分の記事を1件読む(記事を直す画面)。自分の記事にないときと、id の形でない値には、null を返す。
export async function getOwnArticle(
  deps: ProducerProfileDeps,
  owner: ArticleOwner,
  articleId: string,
): Promise<PageArticle | null> {
  if (!UUID_PATTERN.test(articleId)) {
    return null;
  }
  const { data, error } = await deps
    .createUserClient(owner.accessToken)
    .from("producer_page_articles")
    .select(ARTICLE_COLUMNS)
    .eq("producer_id", owner.producerId)
    .eq("id", articleId)
    .maybeSingle();
  if (error) {
    throw error;
  }
  return data && toArticle(data);
}

export type ArticleField = "photoPath" | "heading" | "body";
export type ArticleInput = Record<ArticleField, string>;
export type ArticleValue = Record<ArticleField, string>;
export type ArticleInputError = "required" | "too_long" | "photo_missing";

type ArticleValidation =
  | { ok: true; value: ArticleValue }
  | { ok: false; errors: Partial<Record<ArticleField, ArticleInputError>> };

// 記事の入力を確かめる。画像、見出し、本文の3つとも要る(FR-291)。
// 画像の場所は、形を確かめない。自分が送った画像かは、データベースが確かめる。
export function validateArticle(input: ArticleInput): ArticleValidation {
  const errors: Partial<Record<ArticleField, ArticleInputError>> = {};
  const value: ArticleValue = {
    photoPath: input.photoPath,
    // 1行の欄。送られた値に改行があれば、空白に直す。
    heading: input.heading.replace(/[\r\n]+/g, " ").trim(),
    // 本文は、改行を残す。改行は LF にそろえ、画面の文字数と同じく、1文字と数える。
    body: normalizeNewlines(input.body).trim(),
  };
  if (value.photoPath === "") {
    errors.photoPath = "required";
  }
  const limits = {
    heading: ARTICLE_HEADING_MAX_LENGTH,
    body: ARTICLE_BODY_MAX_LENGTH,
  };
  for (const field of ["heading", "body"] as const) {
    if (value[field] === "") {
      errors[field] = "required";
    } else if (characterLength(value[field]) > limits[field]) {
      errors[field] = "too_long";
    }
  }
  return Object.keys(errors).length > 0
    ? { ok: false, errors }
    : { ok: true, value };
}

// 保存の結果。データベースの関数の返す値と同じである。
//   saved: 保存した。
//   invalid: データベースの決まりに合わなかった(ほかの生産者の画像の場所を送られたときなど)。
//   photo_missing: 新しく登録する画像が、ファイルの保存にない(送ってから時間がたって消えたなど)。
//   limit_reached: すでに10件ある(登録のときだけ)。
//   not_found: 自分の記事にない(更新のときだけ)。
//   not_producer: ログインを終えた、役割が外れていない生産者でない。
const SAVE_ARTICLE_RESULTS = [
  "saved",
  "invalid",
  "photo_missing",
  "limit_reached",
  "not_found",
  "not_producer",
] as const;
export type SaveArticleResult = (typeof SAVE_ARTICLE_RESULTS)[number];

const DELETE_ARTICLE_RESULTS = [
  "deleted",
  "not_found",
  "not_producer",
] as const;
export type DeleteArticleResult = (typeof DELETE_ARTICLE_RESULTS)[number];

// moved: 動かした。unchanged: すでにその位置にある。invalid: 位置が、1 から記事の数までにない。
const MOVE_ARTICLE_RESULTS = [
  "moved",
  "unchanged",
  "invalid",
  "not_found",
  "not_producer",
] as const;
export type MoveArticleResult = (typeof MOVE_ARTICLE_RESULTS)[number];

function toResult<Result extends string>(
  known: readonly Result[],
  value: string,
): Result {
  const result = known.find((candidate) => candidate === value);
  if (!result) {
    throw new Error(`紹介の記事の書き込みの結果が正しくありません: ${value}`);
  }
  return result;
}

// 記事を登録する。順は、いちばん後ろになる。
export async function createArticle(
  deps: ProducerProfileDeps,
  accessToken: string,
  value: ArticleValue,
): Promise<SaveArticleResult> {
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("producer_create_page_article", {
      p_photo_path: value.photoPath,
      p_heading: value.heading,
      p_body: value.body,
    });
  if (error) {
    throw error;
  }
  return toResult(SAVE_ARTICLE_RESULTS, data);
}

// 記事を更新する。id の形でない値は、データベースを呼ばずに not_found を返す。
export async function updateArticle(
  deps: ProducerProfileDeps,
  accessToken: string,
  articleId: string,
  value: ArticleValue,
): Promise<SaveArticleResult> {
  if (!UUID_PATTERN.test(articleId)) {
    return "not_found";
  }
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("producer_update_page_article", {
      p_article_id: articleId,
      p_photo_path: value.photoPath,
      p_heading: value.heading,
      p_body: value.body,
    });
  if (error) {
    throw error;
  }
  return toResult(SAVE_ARTICLE_RESULTS, data);
}

// 記事を削除する。画像のファイルは、使われていない画像を消す処理が消す(OPS-043)。
export async function deleteArticle(
  deps: ProducerProfileDeps,
  accessToken: string,
  articleId: string,
): Promise<DeleteArticleResult> {
  if (!UUID_PATTERN.test(articleId)) {
    return "not_found";
  }
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("producer_delete_page_article", { p_article_id: articleId });
  if (error) {
    throw error;
  }
  return toResult(DELETE_ARTICLE_RESULTS, data);
}

// 記事を、並びの position 番目(1 から数える)に動かす。整数でない位置は、データベースを呼ばずに invalid を返す。
export async function moveArticle(
  deps: ProducerProfileDeps,
  accessToken: string,
  articleId: string,
  position: number,
): Promise<MoveArticleResult> {
  if (!UUID_PATTERN.test(articleId)) {
    return "not_found";
  }
  if (!Number.isSafeInteger(position)) {
    return "invalid";
  }
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("producer_move_page_article", {
      p_article_id: articleId,
      p_position: position,
    });
  if (error) {
    throw error;
  }
  return toResult(MOVE_ARTICLE_RESULTS, data);
}
