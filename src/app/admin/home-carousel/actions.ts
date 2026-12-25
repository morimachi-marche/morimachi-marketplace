"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import {
  readMoveForm,
  type SortableMoveState,
} from "@/components/sortable-list-state";
import type { PhotoUploadResult } from "@/lib/photo-file";
import { ADMIN_LOGIN_PATH, LOGIN_COOKIE } from "@/modules/account";
import {
  createHomeCarouselPhotoUpload,
  createHomeCarouselSlide,
  deleteHomeCarouselSlide,
  moveHomeCarouselSlide,
  updateHomeCarouselSlide,
} from "@/modules/admin";

import { adminAccessToken } from "../access-token";
import { HOME_CAROUSEL_PATH, type HomeCarouselFormState } from "./state";

// トップページのカルーセルの画面の入口(基本設計書の SYS-050)。入力を受け取り、モジュールを呼ぶだけにする。
// 状態を変える操作は、GET では受けず、送り元を確かめる Server Actions で受ける(AUTH-002)。
// 2段階目を終えた管理者かは、求めのたびに確かめ(AUTH-030)、モジュールとデータベースの関数でも、もう一度確かめる(AUTH-039、SYS-018)。
// オーナーとスタッフの両方が使える。

// 画像を1枚送るための URL を出す(SYS-025)。ログインを終えた管理者でないときは、ほかのページへ移さずに signed_out を返し、
// 画面で、ログインし直すことを案内する(入力の途中の値を失わせないため)。管理者かどうかは、モジュールが、リクエストごとの検証
// (AUTH-030)で確かめ、ファイルの保存の行ごとの決まりでも、もう一度確かめる(SYS-018)。
export async function createCarouselPhotoUploadAction(): Promise<PhotoUploadResult> {
  const accessToken = (await cookies()).get(LOGIN_COOKIE.accessToken)?.value;
  const upload = accessToken
    ? await createHomeCarouselPhotoUpload(accessToken)
    : null;
  return upload === null
    ? { status: "signed_out" }
    : { status: "ready", ...upload };
}

function readInput(formData: FormData) {
  return {
    photoPath: text(formData.get("photoPath")),
    heading: text(formData.get("heading")),
    note: text(formData.get("note")),
    link: text(formData.get("link")),
  };
}

// カルーセルに、画像を登録する。登録できたら、一覧に戻り、結果を示す。
export async function createSlideAction(
  _previous: HomeCarouselFormState,
  formData: FormData,
): Promise<HomeCarouselFormState> {
  const accessToken = await adminAccessToken();

  const result = await createHomeCarouselSlide(
    accessToken,
    readInput(formData),
  );
  switch (result.status) {
    case "saved":
      redirect(`${HOME_CAROUSEL_PATH}?result=created`);
    case "invalid":
      return result.fields.length > 0
        ? { status: "invalid", fields: result.fields }
        : { status: "rejected" };
    case "photo_missing":
    case "limit_reached":
      return { status: result.status };
    case "not_signed_in":
      redirect(ADMIN_LOGIN_PATH);
  }
}

// 画像、見出し、一言、移る先を変える。保存したら、その場で読み直し、結果を、ボタンのすぐ上に示す。
export async function updateSlideAction(
  _previous: HomeCarouselFormState,
  formData: FormData,
): Promise<HomeCarouselFormState> {
  const slideId = text(formData.get("slideId"));
  const accessToken = await adminAccessToken();

  const result = await updateHomeCarouselSlide(
    accessToken,
    slideId,
    readInput(formData),
  );
  switch (result.status) {
    case "saved":
      refresh();
      return { status: "saved", at: Date.now() };
    case "invalid":
      return result.fields.length > 0
        ? { status: "invalid", fields: result.fields }
        : { status: "rejected" };
    case "photo_missing":
      return { status: "photo_missing" };
    case "not_found":
      // 画面を開いたあとに、ほかの画面で削除された画像。
      notFound();
    case "not_signed_in":
      redirect(ADMIN_LOGIN_PATH);
  }
}

// 画像を削除する。終えたら、一覧に戻り、結果を示す。
export async function deleteSlideAction(formData: FormData): Promise<void> {
  const slideId = text(formData.get("slideId"));
  const accessToken = await adminAccessToken();

  const result = await deleteHomeCarouselSlide(accessToken, slideId);
  switch (result.status) {
    case "deleted":
      redirect(`${HOME_CAROUSEL_PATH}?result=deleted`);
    case "not_found":
      // すでに削除されている。一覧を開き直して、今の状態を示す。
      redirect(HOME_CAROUSEL_PATH);
    case "not_signed_in":
      redirect(ADMIN_LOGIN_PATH);
  }
}

// 画像を、並びの position 番目に動かす。ページを移らず、その場で一覧を読み直す
// (ページを移ると、画面がページの上に戻り、続けて動かせないため)。
export async function moveSlideAction(
  _previous: SortableMoveState,
  formData: FormData,
): Promise<SortableMoveState> {
  const move = readMoveForm(formData);
  const accessToken = await adminAccessToken();
  const result = await moveHomeCarouselSlide(
    accessToken,
    move.id,
    move.position,
  );
  switch (result.status) {
    case "not_signed_in":
      redirect(ADMIN_LOGIN_PATH);
    case "moved":
    case "unchanged":
      refresh();
      return {
        status: result.status,
        id: move.id,
        via: move.via,
        at: Date.now(),
      };
    case "not_found":
    case "invalid":
      // ほかの画面で、削除されたか、数が変わった。一覧を読み直して、今の状態を示す。
      refresh();
      return { status: "missing", id: move.id, via: move.via, at: Date.now() };
  }
}

function text(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}
