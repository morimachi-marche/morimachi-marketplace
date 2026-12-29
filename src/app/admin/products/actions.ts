"use server";

import { redirect } from "next/navigation";

import { sendAfterResponse } from "@/lib/login-flow";
import { ADMIN_LOGIN_PATH } from "@/modules/account";
import {
  checkProduct,
  closeProductNote,
  hideProduct,
  sendProductNote,
  unhideProduct,
} from "@/modules/product";

import { adminAccessToken } from "../access-token";
import {
  ADMIN_PRODUCTS_PATH,
  adminProductPath,
  type ProductHideFormState,
  type ProductNoteFormState,
} from "./state";

// 管理者の「商品」のページ(SCR-049)の入口(基本設計書の SYS-050)。入力を受け取り、モジュールを呼ぶだけにする。
// 状態を変える操作は、GET では受けず、送り元を確かめる Server Actions で受ける(AUTH-002)。
// 2段階目を終えた管理者かは、求めのたびに確かめ(AUTH-030)、モジュールとデータベースの関数の両方でも確かめる(AUTH-039、SYS-018)。

// 商品を公開停止にする(FR-177、FR-178、FR-180、FR-184)。理由を入れるページのフォームから受ける。
// オーナーとスタッフの両方が使える。公開停止にしたときは、応答のあとに、森びとへ通知を送る(IF-082、IF-105)。
// 結果は、商品の詳細のページに示す。
export async function submitProductHide(
  _previous: ProductHideFormState,
  formData: FormData,
): Promise<ProductHideFormState> {
  const productId = text(formData.get("productId"));
  const reason = text(formData.get("reason"));
  const accessToken = await adminAccessToken();

  const result = await hideProduct(accessToken, productId, reason);
  switch (result.status) {
    case "hidden":
      sendAfterResponse(result.notificationIds);
      redirect(`${adminProductPath(productId)}?result=hidden`);
    case "already_hidden":
    case "not_published":
    case "removed":
      redirect(`${adminProductPath(productId)}?result=${result.status}`);
    case "invalid_reason":
      return { status: "invalid_reason", reason };
    case "not_found":
      // 記録にない商品は、詳細のページを開けないため、一覧に戻す。
      redirect(ADMIN_PRODUCTS_PATH);
    case "not_signed_in":
      redirect(ADMIN_LOGIN_PATH);
  }
}

// 商品の公開停止を解除する(FR-183、FR-184、FR-203、FR-221、FR-224)。作りは、公開停止にする操作と同じである。
// 解除のページを開いたあとに、解除され、もう一度公開停止になっていたときは、解除せず、詳細のページで今の理由を確かめてもらう。
// 役割が外れた森びとの商品の公開停止を解除したときは、通知はない(FR-224)。
export async function submitProductUnhide(
  _previous: ProductHideFormState,
  formData: FormData,
): Promise<ProductHideFormState> {
  const productId = text(formData.get("productId"));
  // 解除のページが示していた公開停止の記録の id。管理者が見た公開停止だけを解除するために渡す(FR-203)。
  const hideRecordId = text(formData.get("hideRecordId"));
  const reason = text(formData.get("reason"));
  const accessToken = await adminAccessToken();

  const result = await unhideProduct(
    accessToken,
    productId,
    hideRecordId,
    reason,
  );
  switch (result.status) {
    case "unhidden":
      sendAfterResponse(result.notificationIds);
      redirect(`${adminProductPath(productId)}?result=unhidden`);
    case "not_hidden":
    case "hide_changed":
      redirect(`${adminProductPath(productId)}?result=${result.status}`);
    case "invalid_reason":
      return { status: "invalid_reason", reason };
    case "not_found":
      redirect(ADMIN_PRODUCTS_PATH);
    case "not_signed_in":
      redirect(ADMIN_LOGIN_PATH);
  }
}

// 新しく公開した商品を、確認済みにする(Issue #466)。商品の詳細の「確認した」から受ける。オーナーとスタッフの両方が使える。
// 確認済みにしたあとは、次の商品を続けて確認できるように、「商品管理」のページに戻す。
export async function submitProductCheck(formData: FormData): Promise<void> {
  const productId = text(formData.get("productId"));
  const accessToken = await adminAccessToken();

  const result = await checkProduct(accessToken, productId);
  switch (result.status) {
    case "checked":
      redirect(`${ADMIN_PRODUCTS_PATH}?result=checked`);
    case "already_checked":
      redirect(`${adminProductPath(productId)}?result=already_checked`);
    case "not_found":
      redirect(ADMIN_PRODUCTS_PATH);
    case "not_signed_in":
      redirect(ADMIN_LOGIN_PATH);
  }
}

// 商品について気づいた点を、森びとに伝える(Issue #466)。商品は、公開のまま変えない。
// 伝えたときは、応答のあとに、森びとへ通知を送る(IF-105)。結果は、商品の詳細のページに示す。
export async function submitProductNote(
  _previous: ProductNoteFormState,
  formData: FormData,
): Promise<ProductNoteFormState> {
  const productId = text(formData.get("productId"));
  const body = text(formData.get("body"));
  const accessToken = await adminAccessToken();

  const result = await sendProductNote(accessToken, productId, body);
  switch (result.status) {
    case "sent":
      sendAfterResponse(result.notificationIds);
      redirect(`${adminProductPath(productId)}?result=note_sent`);
    case "already_open":
      redirect(`${adminProductPath(productId)}?result=note_already_open`);
    case "not_published":
    case "hidden":
    case "removed":
      redirect(`${adminProductPath(productId)}?result=note_unavailable`);
    case "invalid_body":
      return { status: "invalid_body" };
    case "not_found":
      redirect(ADMIN_PRODUCTS_PATH);
    case "not_signed_in":
      redirect(ADMIN_LOGIN_PATH);
  }
}

// 伝えた気づいた点を終える(Issue #466 の「確認した」)。森びとの画面の案内が消える。森びとには、通知しない。
// 終えるのは、フォームが持つ id の気づいた点(画面に示していたもの)だけである。すでに終えていたときは、商品の詳細に戻し、
// 今の状態(ほかの管理者が、新しく伝えた気づいた点があれば、それ)を示す。終えたあとは、「商品管理」のページに戻す。
export async function submitProductNoteClose(
  formData: FormData,
): Promise<void> {
  const productId = text(formData.get("productId"));
  const noteId = text(formData.get("noteId"));
  const accessToken = await adminAccessToken();

  const result = await closeProductNote(accessToken, productId, noteId);
  switch (result.status) {
    case "closed":
      redirect(`${ADMIN_PRODUCTS_PATH}?result=note_closed`);
    case "not_open":
      redirect(`${adminProductPath(productId)}?result=note_not_open`);
    case "not_found":
      redirect(ADMIN_PRODUCTS_PATH);
    case "not_signed_in":
      redirect(ADMIN_LOGIN_PATH);
  }
}

function text(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}
