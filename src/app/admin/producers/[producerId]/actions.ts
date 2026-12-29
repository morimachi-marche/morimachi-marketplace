"use server";

import { redirect } from "next/navigation";

import { sendAfterResponse } from "@/lib/login-flow";
import {
  ADMIN_LOGIN_PATH,
  removeProducerSecondFactors,
} from "@/modules/account";
import {
  changeProducerFeeRate,
  hideProducerPage,
  sendProducerPageHideUnresolved,
  unhideProducerPage,
} from "@/modules/producer";

import { adminAccessToken } from "../../access-token";
import type { UnresolvedNoteFormState } from "../../unresolved-note-form";
import {
  type FeeRateFormState,
  type PageHideFormState,
  producerDetailPath,
  PRODUCERS_PATH,
} from "../state";

// 生産者の詳細(SCR-048)の入口(基本設計書の SYS-050)。入力を受け取り、モジュールを呼ぶだけにする。
// 状態を変える操作は、GET では受けず、送り元を確かめる Server Actions で受ける(AUTH-002)。
// 2段階目を終えた管理者かは、求めのたびに確かめ(AUTH-030)、オーナーかは、モジュールとデータベースの関数の両方で確かめる(AUTH-039、SYS-018)。

// アプリケーション手数料の率を変える(FR-015、FR-279)。率の形は、モジュールが確かめる。
export async function submitFeeRate(
  _previous: FeeRateFormState,
  formData: FormData,
): Promise<FeeRateFormState> {
  const producerId = text(formData.get("producerId"));
  const percent = text(formData.get("percent"));
  const accessToken = await adminAccessToken();

  const result = await changeProducerFeeRate(accessToken, producerId, percent);
  switch (result.status) {
    case "changed":
      redirect(`${producerDetailPath(producerId)}?result=fee_rate_changed`);
    case "unchanged":
    case "invalid_percent":
    case "removed":
    case "not_owner":
    case "not_found":
      return { status: result.status, percent };
    case "not_signed_in":
      redirect(ADMIN_LOGIN_PATH);
  }
}

// 2段階認証の手段の登録をすべて消す(FR-234、FR-245、FR-254)。確かめのページのフォームから受ける。
// オーナーとスタッフの両方が使える。管理者かは、モジュールとデータベースの関数の両方で確かめる(AUTH-039、SYS-018)。
// 消したときは、応答のあとに、本人へ知らせを送る(FR-228、IF-105)。結果は、生産者の詳細のページに示す。
export async function submitSecondFactorRemoval(
  formData: FormData,
): Promise<void> {
  const producerId = text(formData.get("producerId"));
  const accessToken = await adminAccessToken();

  const result = await removeProducerSecondFactors(accessToken, producerId);
  switch (result.status) {
    case "removed":
      sendAfterResponse(result.notificationIds);
      redirect(
        `${producerDetailPath(producerId)}?result=second_factors_removed`,
      );
    case "no_factors":
      redirect(`${producerDetailPath(producerId)}?result=no_second_factors`);
    case "not_producer":
      // 生産者の id の形が違うときは、詳細のページを開けないため、一覧に戻す。
      redirect(
        UUID_PATTERN.test(producerId)
          ? `${producerDetailPath(producerId)}?result=second_factors_not_producer`
          : PRODUCERS_PATH,
      );
    case "not_signed_in":
      redirect(ADMIN_LOGIN_PATH);
  }
}

// 森びとのページを公開停止にする。公開停止のページには、別の理由の公開停止を追加する(FR-300〜FR-302、FR-307)。
// 理由を入れるページ(公開停止にする、公開停止を追加する)のフォームから受ける。どちらになるかは、データベースの関数が、
// そのときのページの状態で決める。
// オーナーとスタッフの両方が使える。管理者かは、モジュールとデータベースの関数の両方で確かめる(AUTH-039、SYS-018)。
// 公開停止にしたときと、追加したときは、応答のあとに、本人へ通知を送る(IF-111、IF-105)。結果は、森びとの詳細のページに示す。
export async function submitPageHide(
  _previous: PageHideFormState,
  formData: FormData,
): Promise<PageHideFormState> {
  const producerId = text(formData.get("producerId"));
  const reason = text(formData.get("reason"));
  const accessToken = await adminAccessToken();

  const result = await hideProducerPage(accessToken, producerId, reason);
  switch (result.status) {
    case "hidden":
      sendAfterResponse(result.notificationIds);
      redirect(`${producerDetailPath(producerId)}?result=page_hidden`);
    case "hide_added":
      sendAfterResponse(result.notificationIds);
      redirect(`${producerDetailPath(producerId)}?result=page_hide_added`);
    case "duplicate_reason":
      redirect(
        `${producerDetailPath(producerId)}?result=page_duplicate_reason`,
      );
    case "removed":
      redirect(`${producerDetailPath(producerId)}?result=page_hide_removed`);
    case "invalid_reason":
      return { status: "invalid_reason", reason };
    case "not_found":
      // 記録にない森びとは、詳細のページを開けないため、一覧に戻す。
      redirect(PRODUCERS_PATH);
    case "not_signed_in":
      redirect(ADMIN_LOGIN_PATH);
  }
}

// 森びとのページの公開停止を1件、解除する(FR-304〜FR-307)。作りは、公開停止にする操作と同じである。
// 解除するのは、解除のページが示していた1件だけである。その公開停止が、すでに解除されていたときは、何も変えず、
// 詳細のページで今の状態を確かめてもらう。
// 役割が外れた森びとのページの公開停止を解除したときは、通知はない(FR-306)。
export async function submitPageUnhide(
  _previous: PageHideFormState,
  formData: FormData,
): Promise<PageHideFormState> {
  const producerId = text(formData.get("producerId"));
  // 解除のページが示していた公開停止の記録の id。管理者が見た公開停止だけを解除するために渡す(FR-304)。
  const hideRecordId = text(formData.get("hideRecordId"));
  const reason = text(formData.get("reason"));
  const accessToken = await adminAccessToken();

  const result = await unhideProducerPage(
    accessToken,
    producerId,
    hideRecordId,
    reason,
  );
  switch (result.status) {
    case "unhidden":
      sendAfterResponse(result.notificationIds);
      redirect(`${producerDetailPath(producerId)}?result=page_unhidden`);
    case "unhidden_one":
      sendAfterResponse(result.notificationIds);
      redirect(`${producerDetailPath(producerId)}?result=page_unhidden_one`);
    case "not_hidden":
      redirect(`${producerDetailPath(producerId)}?result=page_not_hidden`);
    case "already_unhidden":
      redirect(
        `${producerDetailPath(producerId)}?result=page_already_unhidden`,
      );
    case "invalid_reason":
      return { status: "invalid_reason", reason };
    case "not_found":
      redirect(PRODUCERS_PATH);
    case "not_signed_in":
      redirect(ADMIN_LOGIN_PATH);
  }
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function text(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}

// 森びとのページの公開停止の1件について、修正が済んでいないことを、森びとに伝える(Issue #478。FR-356)。公開停止は、解除しない。
// 作りは、商品の公開停止の操作(admin/products/actions.ts の submitProductHideUnresolved)と同じである。
// 伝えたときは、応答のあとに、森びとへ通知を送る(IF-113、IF-105)。
export async function submitPageHideUnresolved(
  _previous: UnresolvedNoteFormState,
  formData: FormData,
): Promise<UnresolvedNoteFormState> {
  const producerId = text(formData.get("producerId"));
  const hideRecordId = text(formData.get("hideRecordId"));
  const fixReportedAt = text(formData.get("fixReportedAt"));
  const body = text(formData.get("body"));
  const accessToken = await adminAccessToken();

  const result = await sendProducerPageHideUnresolved(
    accessToken,
    producerId,
    hideRecordId,
    fixReportedAt,
    body,
  );
  switch (result.status) {
    case "sent":
      sendAfterResponse(result.notificationIds);
      redirect(`${producerDetailPath(producerId)}?result=page_unresolved_sent`);
    case "already_unhidden":
      redirect(
        `${producerDetailPath(producerId)}?result=page_already_unhidden`,
      );
    case "not_reported":
    case "report_changed":
    case "removed":
      redirect(
        `${producerDetailPath(producerId)}?result=page_unresolved_${result.status}`,
      );
    case "invalid_body":
      return { status: "invalid_body" };
    case "not_found":
      redirect(PRODUCERS_PATH);
    case "not_signed_in":
      redirect(ADMIN_LOGIN_PATH);
  }
}
