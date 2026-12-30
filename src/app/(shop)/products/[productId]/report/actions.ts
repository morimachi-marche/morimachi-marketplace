"use server";

import { redirect } from "next/navigation";

import { isHumanRequest } from "@/lib/bot-check";
import { requireLoggedInMember } from "@/lib/current-member";
import { sendAfterResponse } from "@/lib/login-flow";
import { sendProductReport } from "@/modules/product";

import { productReportPath } from "../../paths";
import type { ProductReportFormState } from "./state";

// 商品の報告(Issue #465)の入口(基本設計書の SYS-050)。入力を受け取り、モジュールを呼ぶだけにする。
// 最初に、人のブラウザからの送信かどうかを確かめる(AUTH-042)。確かめられない送信は、入力を見ずに断る。
// 続けての送信は、データベースの関数が断る(画面を通さないリクエストでも、止まるようにするため。NFR-011)。
// 報告したときは、応答のあとに、森びとへ通知を送る(IF-105)。
export async function submitProductReport(
  _previous: ProductReportFormState,
  formData: FormData,
): Promise<ProductReportFormState> {
  if (!(await isHumanRequest())) {
    return { status: "rejected" };
  }
  const productId = text(formData.get("productId"));
  const path = productReportPath(productId);
  const { accessToken } = await requireLoggedInMember(path);

  const result = await sendProductReport(accessToken, productId, {
    kind: text(formData.get("kind")),
    body: text(formData.get("body")),
  });
  switch (result.status) {
    case "reported":
      sendAfterResponse(result.notificationIds);
      redirect(`${path}?result=reported`);
    case "invalid":
      return { status: "invalid" };
    case "not_signed_in":
      // 確かめたあとに、ログアウトしたとき。もう一度、ログインを求める。
      redirect(path);
    default:
      return { status: "refused", reason: result.status };
  }
}

function text(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}
