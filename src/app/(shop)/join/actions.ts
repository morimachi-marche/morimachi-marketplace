"use server";

import { isHumanRequest } from "@/lib/bot-check";
import { submitShopApplication } from "@/modules/producer";

import type { ShopApplicationFormState } from "./state";

// 出店の申し込み(SCR-076。Issue #434)の入口(基本設計書の SYS-050)。入力を受け取り、モジュールを呼ぶだけにする。
// 最初に、人のブラウザからの送信かどうかを確かめる(AUTH-042)。確かめられない送信は、入力を見ずに断る。
// 同じ送信元から続く送信は、この入口に届く前に、Vercel のファイアウォールが止める(AUTH-043)。
// 送った人にも管理者にも、メールは送らない。
export async function submitApplication(
  _previous: ShopApplicationFormState,
  formData: FormData,
): Promise<ShopApplicationFormState> {
  if (!(await isHumanRequest())) {
    return { status: "rejected" };
  }
  return submitShopApplication({
    applicantName: text(formData.get("applicantName")),
    shopName: text(formData.get("shopName")),
    email: text(formData.get("email")),
    items: text(formData.get("items")),
  });
}

function text(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}
