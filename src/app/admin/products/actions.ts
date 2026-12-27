"use server";

import { redirect } from "next/navigation";

import { sendAfterResponse } from "@/lib/login-flow";
import { ADMIN_LOGIN_PATH } from "@/modules/account";
import { hideProduct, unhideProduct } from "@/modules/product";

import { adminAccessToken } from "../access-token";
import {
  ADMIN_PRODUCTS_PATH,
  adminProductPath,
  type ProductHideFormState,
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
// 役割が外れた森びとの商品の公開停止を解除したときは、通知はない(FR-224)。
export async function submitProductUnhide(
  _previous: ProductHideFormState,
  formData: FormData,
): Promise<ProductHideFormState> {
  const productId = text(formData.get("productId"));
  const reason = text(formData.get("reason"));
  const accessToken = await adminAccessToken();

  const result = await unhideProduct(accessToken, productId, reason);
  switch (result.status) {
    case "unhidden":
      sendAfterResponse(result.notificationIds);
      redirect(`${adminProductPath(productId)}?result=unhidden`);
    case "not_hidden":
      redirect(`${adminProductPath(productId)}?result=not_hidden`);
    case "invalid_reason":
      return { status: "invalid_reason", reason };
    case "not_found":
      redirect(ADMIN_PRODUCTS_PATH);
    case "not_signed_in":
      redirect(ADMIN_LOGIN_PATH);
  }
}

function text(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}
