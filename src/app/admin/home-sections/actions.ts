"use server";

import { refresh } from "next/cache";
import { notFound, redirect } from "next/navigation";

import {
  readMoveForm,
  type SortableMoveState,
} from "@/components/sortable-list-state";
import { ADMIN_LOGIN_PATH } from "@/modules/account";
import {
  addHomeSectionItem,
  createHomeSection,
  deleteHomeSection,
  moveHomeSection,
  moveHomeSectionItem,
  removeHomeSectionItem,
  updateHomeSection,
} from "@/modules/admin";

import { adminAccessToken } from "../access-token";
import {
  type AddItemState,
  type HomeSectionFormState,
  HOME_SECTIONS_PATH,
  homeSectionEditPath,
} from "./state";

// トップページのセクションの画面の入口(基本設計書の SYS-050)。入力を受け取り、モジュールを呼ぶだけにする。
// 状態を変える操作は、GET では受けず、送り元を確かめる Server Actions で受ける(AUTH-002)。
// 2段階目を終えた管理者かは、求めのたびに確かめ(AUTH-030)、モジュールとデータベースの関数でも、もう一度確かめる(AUTH-039、SYS-018)。
// オーナーとスタッフの両方が使える。

// セクションを追加する。追加できたら、編集の画面へ移る(続けて、並べるものを選ぶため)。
export async function createSectionAction(
  _previous: HomeSectionFormState,
  formData: FormData,
): Promise<HomeSectionFormState> {
  const kind = text(formData.get("kind"));
  const input = {
    kind,
    heading: text(formData.get("heading")),
    note: text(formData.get("note")),
  };
  const accessToken = await adminAccessToken();
  const kindMissing = kind !== "product" && kind !== "producer";

  // モジュールは、見出しと一言を先に確かめる。種類を選んでいないときも、見出しと一言の誤りを一緒に示せる。
  const result = await createHomeSection(accessToken, input);
  switch (result.status) {
    case "saved":
      redirect(`${homeSectionEditPath(result.sectionId)}?result=created`);
    case "invalid":
      return result.fields.length > 0 || kindMissing
        ? { status: "invalid", fields: result.fields, kind: kindMissing }
        : { status: "rejected" };
    case "limit_reached":
      return { status: "limit_reached" };
    case "not_signed_in":
      redirect(ADMIN_LOGIN_PATH);
  }
}

// セクションの見出しと一言を変える。保存したら、その場で読み直し、結果を、ボタンのすぐ上に示す。
export async function updateSectionAction(
  _previous: HomeSectionFormState,
  formData: FormData,
): Promise<HomeSectionFormState> {
  const sectionId = text(formData.get("sectionId"));
  const accessToken = await adminAccessToken();

  const result = await updateHomeSection(accessToken, sectionId, {
    heading: text(formData.get("heading")),
    note: text(formData.get("note")),
  });
  switch (result.status) {
    case "saved":
      refresh();
      return { status: "saved", at: Date.now() };
    case "invalid":
      return result.fields.length > 0
        ? { status: "invalid", fields: result.fields, kind: false }
        : { status: "rejected" };
    case "not_found":
      // 画面を開いたあとに、ほかの画面で削除されたセクション。
      notFound();
    case "not_signed_in":
      redirect(ADMIN_LOGIN_PATH);
  }
}

// セクションを削除する。終えたら、セクションの一覧に戻り、結果を示す。
export async function deleteSectionAction(formData: FormData): Promise<void> {
  const sectionId = text(formData.get("sectionId"));
  const accessToken = await adminAccessToken();

  const result = await deleteHomeSection(accessToken, sectionId);
  switch (result.status) {
    case "deleted":
      redirect(`${HOME_SECTIONS_PATH}?result=deleted`);
    case "not_found":
      // すでに削除されている。一覧を開き直して、今の状態を示す。
      redirect(HOME_SECTIONS_PATH);
    case "not_signed_in":
      redirect(ADMIN_LOGIN_PATH);
  }
}

// 並べ替えの結果を、並べ替えの一覧の状態にする。ページを移らず、その場で一覧を読み直す
// (ページを移ると、画面がページの上に戻り、続けて動かせないため)。
function moved(
  status: "moved" | "unchanged" | "invalid" | "not_found" | "not_signed_in",
  move: ReturnType<typeof readMoveForm>,
): SortableMoveState {
  switch (status) {
    case "not_signed_in":
      redirect(ADMIN_LOGIN_PATH);
    case "moved":
    case "unchanged":
      refresh();
      return { status, id: move.id, via: move.via, at: Date.now() };
    case "not_found":
    case "invalid":
      // ほかの画面で、削除されたか、数が変わった。一覧を読み直して、今の状態を示す。
      refresh();
      return { status: "missing", id: move.id, via: move.via, at: Date.now() };
  }
}

// セクションを、並びの position 番目に動かす。
export async function moveSectionAction(
  _previous: SortableMoveState,
  formData: FormData,
): Promise<SortableMoveState> {
  const move = readMoveForm(formData);
  const accessToken = await adminAccessToken();
  const result = await moveHomeSection(accessToken, move.id, move.position);
  return moved(result.status, move);
}

// セクションに並べたものを、そのセクションの中で、position 番目に動かす。
export async function moveItemAction(
  _previous: SortableMoveState,
  formData: FormData,
): Promise<SortableMoveState> {
  const move = readMoveForm(formData);
  const accessToken = await adminAccessToken();
  const result = await moveHomeSectionItem(accessToken, move.id, move.position);
  return moved(result.status, move);
}

// セクションに、商品か森びとを足す。足したら、その場で読み直す(検索の結果を見たまま、続けて足せるようにするため)。
export async function addItemAction(
  _previous: AddItemState,
  formData: FormData,
): Promise<AddItemState> {
  const sectionId = text(formData.get("sectionId"));
  const targetId = text(formData.get("targetId"));
  const accessToken = await adminAccessToken();

  const result = await addHomeSectionItem(accessToken, sectionId, targetId);
  switch (result.status) {
    case "added":
    case "already_added":
    case "limit_reached":
    case "not_listed":
      refresh();
      return { status: result.status };
    case "not_found":
      // 画面を開いたあとに、ほかの画面で削除されたセクション。
      notFound();
    case "not_signed_in":
      redirect(ADMIN_LOGIN_PATH);
  }
}

// セクションから、並べたものを外す。外したら、その場で読み直す。すでに外されていたときも、読み直して、今の状態を示す。
export async function removeItemAction(formData: FormData): Promise<void> {
  const itemId = text(formData.get("itemId"));
  const accessToken = await adminAccessToken();

  const result = await removeHomeSectionItem(accessToken, itemId);
  if (result.status === "not_signed_in") {
    redirect(ADMIN_LOGIN_PATH);
  }
  refresh();
}

function text(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}
