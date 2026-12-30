// 商品の報告に答えるフォームの状態。答えたときは、「お知らせ」のページへ移るため、状態は返さない。
//   idle: まだ送っていない。
//   invalid_answer: 答えを選んでいない。
//   invalid_reason: 「問題ありません」の理由が空か、長すぎる。
export type ReportAnswerFormState = {
  status: "idle" | "invalid_answer" | "invalid_reason";
};

export const initialReportAnswerFormState: ReportAnswerFormState = {
  status: "idle",
};

export const REPORT_ANSWER_MESSAGES = {
  answer_required: "答えを選んでください。",
  reason_required: "理由を入力してください。",
  reason_too_long: "長すぎます。短くしてください。",
} as const;
