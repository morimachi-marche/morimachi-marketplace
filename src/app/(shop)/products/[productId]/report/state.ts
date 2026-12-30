import type { ProductReportRefusal } from "@/modules/product";

// 商品の報告のフォームの状態。送れたときは、報告のページを開き直して結果を示すため、状態は返さない。
//   idle: まだ送っていない。
//   rejected: 人のブラウザからの送信かを、確かめられなかった。
//   invalid: 種類がないか、内容が空か、長すぎる。
//   refused: 報告できない(理由は reason)。画面を開いたあとに、商品が表示されなくなったときなど。
export type ProductReportFormState =
  | { status: "idle" }
  | { status: "rejected" }
  | { status: "invalid" }
  | { status: "refused"; reason: ProductReportRefusal };

export const initialProductReportFormState: ProductReportFormState = {
  status: "idle",
};

// 報告できない理由の文。報告のページを開いたときと、送ったときに、同じ文を示す。
export const PRODUCT_REPORT_REFUSAL_MESSAGES: Record<
  ProductReportRefusal,
  string
> = {
  not_found: "この商品は、今、お客さんに表示されていないため、報告できません。",
  own_product: "自分の商品は、報告できません。",
  already_reported:
    "この商品には、あなたの報告が、すでに届いています。森びとが答えるまで、もう一度は送れません。",
  too_many:
    "報告は、24時間に5件まで送れます。時間をおいて、もう一度お試しください。",
};

export const PRODUCT_REPORT_FORM_MESSAGES = {
  kind_required: "報告の種類を選んでください。",
  body_required: "内容を入力してください。",
  body_too_long: "長すぎます。短くしてください。",
} as const;
