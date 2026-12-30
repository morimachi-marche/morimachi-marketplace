"use server";

import { redirect } from "next/navigation";

import { sendAfterResponse } from "@/lib/login-flow";
import { ADMIN_LOGIN_PATH } from "@/modules/account";
import {
  declineShopApplication,
  inviteShopApplicant,
} from "@/modules/producer";

import { adminAccessToken } from "../../access-token";
import { SHOP_APPLICATIONS_PATH } from "../state";
import type { ShopApplicationResult } from "./state";

// 出店の申し込みの一覧(SCR-077。Issue #434)の入口(基本設計書の SYS-050)。モジュールを呼ぶだけにする。
// 状態を変える操作は、GET では受けず、送信元を確かめる Server Actions で受ける(AUTH-002)。
// 2段階目を終えた管理者かは、リクエストのたびに確かめ(AUTH-030)、データベースの関数でも確かめる(SYS-018)。

// 申し込んだ人に、招待を送る(FR-001)。招待のメールは、応答を返したあとに送る。
export async function inviteApplicant(formData: FormData): Promise<void> {
  const accessToken = await adminAccessToken();
  const result = await inviteShopApplicant(
    accessToken,
    text(formData.get("applicationId")),
  );
  switch (result.status) {
    case "sent":
      sendAfterResponse([result.notificationId]);
      finish("invited");
    case "not_signed_in":
      redirect(ADMIN_LOGIN_PATH);
    default:
      finish(result.status);
  }
}

// 申し込んだ人を招待しないことを記録する。相手には、何も送らない。
export async function declineApplicant(formData: FormData): Promise<void> {
  const accessToken = await adminAccessToken();
  const result = await declineShopApplication(
    accessToken,
    text(formData.get("applicationId")),
  );
  if (result.status === "not_signed_in") {
    redirect(ADMIN_LOGIN_PATH);
  }
  finish(result.status);
}

// 一覧へ戻り、結果を示す。
function finish(result: ShopApplicationResult): never {
  redirect(`${SHOP_APPLICATIONS_PATH}?result=${result}`);
}

function text(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}
