"use server";

import { refresh } from "next/cache";
import { notFound, redirect } from "next/navigation";

import { getLoggedInMember } from "@/lib/current-member";
import {
  type ArticleInput,
  createProducerPageArticle,
  deleteProducerPageArticle,
  moveProducerPageArticle,
  updateProducerPageArticle,
  validateArticle,
} from "@/modules/producer";

import {
  type ArticleFormState,
  type ArticleListResult,
  ARTICLES_PATH,
  type MoveArticleState,
  type MoveVia,
} from "./state";

// 紹介の記事(こだわり)の画面の入口(FR-291)。入力を確かめ、モジュールを呼ぶだけにする(SYS-050)。
// 状態を変える操作は、送り元を確かめる Server Actions で受ける(AUTH-002)。
// 自分の記事だけを書けることと、ログインを終えた、役割が外れていない森びとかは、書き込みのデータベースの関数が、
// その人のログインの状態で確かめる(AUTH-030、AUTH-039)。ログインしていないときと、森びとでないときは、記事の一覧を開き直し、
// ページの確かめ(requireProducer)に、行き先を任せる。

// 記事を登録する(articleId が空のとき)か、更新する。保存できたら、記事の一覧へ移り、結果を示す。
export async function saveArticleAction(
  _previous: ArticleFormState,
  formData: FormData,
): Promise<ArticleFormState> {
  const articleId = text(formData.get("articleId"));
  const input: ArticleInput = {
    photoPath: text(formData.get("photoPath")),
    heading: text(formData.get("heading")),
    body: text(formData.get("body")),
  };
  const accessToken = await accessTokenOrReopen();
  const validation = validateArticle(input);
  if (!validation.ok) {
    return {
      status: "invalid",
      errors: validation.errors,
      failure: null,
      input,
    };
  }
  const result =
    articleId === ""
      ? await createProducerPageArticle(accessToken, validation.value)
      : await updateProducerPageArticle(
          accessToken,
          articleId,
          validation.value,
        );
  switch (result) {
    case "saved":
      redirect(listPath(articleId === "" ? "created" : "updated"));
    case "not_producer":
      redirect(ARTICLES_PATH);
    case "not_found":
      // 画面を開いたあとに、ほかの画面で削除された記事。
      notFound();
    case "photo_missing":
      // 選んだ画像が、送ってから時間がたって使えなくなったとき。選び直してもらう。
      return {
        status: "invalid",
        errors: { photoPath: "photo_missing" },
        failure: null,
        input,
      };
    case "limit_reached":
      return { status: "invalid", errors: {}, failure: "limit_reached", input };
    case "invalid":
      // Next.js の確かめを通ったあとでは起きない(データベースの決まりと同じ確かめをしているため)。
      // 起きたときは、入力を消さずに、誤りとしてフォームに戻す。
      return { status: "invalid", errors: {}, failure: "rejected", input };
  }
}

// 記事を削除する。終えたら、記事の一覧に戻り、結果を示す。
export async function deleteArticleAction(formData: FormData): Promise<void> {
  const articleId = text(formData.get("articleId"));
  const accessToken = await accessTokenOrReopen();
  const result = await deleteProducerPageArticle(accessToken, articleId);
  switch (result) {
    case "deleted":
      redirect(listPath("deleted"));
    case "not_found":
      // すでに削除されている。一覧を開き直して、今の状態を示す。
      redirect(ARTICLES_PATH);
    case "not_producer":
      redirect(ARTICLES_PATH);
  }
}

// 記事を、並びの position 番目に動かす。ページを移らず、その場で一覧を読み直す
// (ページを移ると、画面がページの上に戻り、続けて動かせないため)。
export async function moveArticleAction(
  _previous: MoveArticleState,
  formData: FormData,
): Promise<MoveArticleState> {
  const articleId = text(formData.get("articleId"));
  const position = Number(text(formData.get("position")));
  const viaInput = text(formData.get("via"));
  const via: MoveVia =
    viaInput === "up" || viaInput === "down" ? viaInput : "drag";
  const accessToken = await accessTokenOrReopen();
  const result = await moveProducerPageArticle(
    accessToken,
    articleId,
    position,
  );
  switch (result) {
    case "not_producer":
      redirect(ARTICLES_PATH);
    case "moved":
    case "unchanged":
      refresh();
      return { status: result, articleId, via, at: Date.now() };
    case "not_found":
    case "invalid":
      // ほかの画面で、記事が削除されたか、記事の数が変わった。一覧を読み直して、今の状態を示す。
      refresh();
      return { status: "missing", articleId, via, at: Date.now() };
  }
}

function listPath(result: ArticleListResult): string {
  return `${ARTICLES_PATH}?result=${result}`;
}

async function accessTokenOrReopen(): Promise<string> {
  const member = await getLoggedInMember();
  if (!member) {
    redirect(ARTICLES_PATH);
  }
  return member.accessToken;
}

function text(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}
