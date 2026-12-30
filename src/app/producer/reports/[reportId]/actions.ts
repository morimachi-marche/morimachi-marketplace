"use server";

import { redirect } from "next/navigation";

import { requireProducer } from "@/lib/current-producer";
import { answerProductReport } from "@/modules/product";

import {
  PRODUCER_NOTICES_PATH,
  PRODUCER_REPORT_ANSWERED_PATH,
  producerReportPath,
} from "../../producer-paths";
import type { ReportAnswerFormState } from "./state";

// 商品の報告に答える操作(Issue #465)の入口(基本設計書の SYS-050)。入力を受け取り、モジュールを呼ぶだけにする。
// 自分の商品への報告かは、データベースの関数が、その人のログインの状態で確かめる(AUTH-040)。
// 答えたあとは、ほかの報告に続けて答えられるように、「お知らせ」のページに戻す。
export async function submitReportAnswer(
  _previous: ReportAnswerFormState,
  formData: FormData,
): Promise<ReportAnswerFormState> {
  const reportId = text(formData.get("reportId"));
  const { accessToken } = await requireProducer(producerReportPath(reportId));

  const result = await answerProductReport(accessToken, reportId, {
    answer: text(formData.get("answer")),
    reason: text(formData.get("reason")),
  });
  switch (result) {
    case "answered":
      redirect(PRODUCER_REPORT_ANSWERED_PATH);
    case "already_answered":
      // すでに答えた報告では、報告のページを開き直し、送った答えを示す。
      redirect(producerReportPath(reportId));
    case "invalid_answer":
    case "invalid_reason":
      return { status: result };
    case "not_found":
    case "not_producer":
      redirect(PRODUCER_NOTICES_PATH);
  }
}

function text(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}
