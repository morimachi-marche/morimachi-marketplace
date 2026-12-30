"use server";

import { redirect } from "next/navigation";

import { sendAfterResponse } from "@/lib/login-flow";
import { ADMIN_LOGIN_PATH } from "@/modules/account";
import {
  checkProduct,
  closeProductNote,
  closeProductReport,
  hideProduct,
  sendProductHideUnresolved,
  sendProductNote,
  unhideProduct,
} from "@/modules/product";

import { adminAccessToken } from "../access-token";
import type { UnresolvedNoteFormState } from "../unresolved-note-form";
import {
  ADMIN_PRODUCTS_PATH,
  adminProductPath,
  type ProductHideFormState,
  type ProductNoteFormState,
} from "./state";

// 管理者の「商品」のページ(SCR-049)の入口(基本設計書の SYS-050)。入力を受け取り、モジュールを呼ぶだけにする。
// 状態を変える操作は、GET では受けず、送り元を確かめる Server Actions で受ける(AUTH-002)。
// 2段階目を終えた管理者かは、求めのたびに確かめ(AUTH-030)、モジュールとデータベースの関数の両方でも確かめる(AUTH-039、SYS-018)。

// 商品を公開停止にする。公開停止の商品には、別の理由の公開停止を追加する(FR-177、FR-178、FR-180、FR-184)。
// 理由を入れるページ(公開停止にする、公開停止を追加する)のフォームから受ける。どちらになるかは、データベースの関数が、
// そのときの商品の状態で決める。
// オーナーとスタッフの両方が使える。公開停止にしたときと、追加したときは、応答のあとに、森びとへ通知を送る(IF-082、IF-105)。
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
    case "hide_added":
      sendAfterResponse(result.notificationIds);
      redirect(`${adminProductPath(productId)}?result=${result.status}`);
    case "duplicate_reason":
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

// 商品の公開停止を1件、解除する(FR-183、FR-184、FR-203、FR-221、FR-224)。作りは、公開停止にする操作と同じである。
// 解除するのは、解除のページが示していた1件だけである。その公開停止が、すでに解除されていたときは、何も変えず、
// 詳細のページで今の状態を確かめてもらう。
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
    case "unhidden_one":
      sendAfterResponse(result.notificationIds);
      redirect(`${adminProductPath(productId)}?result=${result.status}`);
    case "not_hidden":
    case "already_unhidden":
      redirect(`${adminProductPath(productId)}?result=${result.status}`);
    case "invalid_reason":
      return { status: "invalid_reason", reason };
    case "not_found":
      redirect(ADMIN_PRODUCTS_PATH);
    case "not_signed_in":
      redirect(ADMIN_LOGIN_PATH);
  }
}

// 商品の公開停止の1件について、修正が済んでいないことを、森びとに伝える(Issue #478。FR-354)。公開停止は、解除しない。
// 伝えるのは、内容を入れるページが示していた1件の、示していた報告についてだけである。その公開停止が、すでに解除されていたとき、
// 報告がなくなっていたとき(すでに伝えた)、森びとが、もう一度報告していたときは、何も伝えず、詳細のページで今の状態を
// 確かめてもらう。伝えたときは、応答のあとに、森びとへ通知を送る(IF-113、IF-105)。
export async function submitProductHideUnresolved(
  _previous: UnresolvedNoteFormState,
  formData: FormData,
): Promise<UnresolvedNoteFormState> {
  const productId = text(formData.get("productId"));
  const hideRecordId = text(formData.get("hideRecordId"));
  const fixReportedAt = text(formData.get("fixReportedAt"));
  const body = text(formData.get("body"));
  const accessToken = await adminAccessToken();

  const result = await sendProductHideUnresolved(
    accessToken,
    productId,
    hideRecordId,
    fixReportedAt,
    body,
  );
  switch (result.status) {
    case "sent":
      sendAfterResponse(result.notificationIds);
      redirect(`${adminProductPath(productId)}?result=unresolved_sent`);
    case "already_unhidden":
      redirect(`${adminProductPath(productId)}?result=already_unhidden`);
    case "not_reported":
    case "report_changed":
    case "removed":
      redirect(
        `${adminProductPath(productId)}?result=unresolved_${result.status}`,
      );
    case "invalid_body":
      return { status: "invalid_body" };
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

// お客さんからの報告を、対応済みにする(Issue #465)。報告は「対応が要る商品」から外れる。森びとには、通知しない。
// 対応済みにするのは、フォームが持つ id の報告だけである。同じ商品に、ほかの報告が残っていることがあるため、
// 商品の詳細に戻す。
export async function submitProductReportClose(
  formData: FormData,
): Promise<void> {
  const productId = text(formData.get("productId"));
  const reportId = text(formData.get("reportId"));
  const accessToken = await adminAccessToken();

  const result = await closeProductReport(accessToken, productId, reportId);
  switch (result.status) {
    case "closed":
    case "already_closed":
    case "not_needed":
      redirect(`${adminProductPath(productId)}?result=report_${result.status}`);
    case "not_found":
      redirect(ADMIN_PRODUCTS_PATH);
    case "not_signed_in":
      redirect(ADMIN_LOGIN_PATH);
  }
}

function text(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}
