// 売上の受け取り(SCR-040、SCR-041)の状態(Issue #481)。サイトが最後に Stripe から読み直した値(ENT-005)から決める。
// - preparing: Stripe のアカウントがまだない(TRN-034 の下の注記)。部品は置けない。
// - registered: Stripe が生産者の入力を待っておらず、支払いの受け付けが有効である。登録した情報の確認と変更の部品を出す。
// - required: Stripe が生産者の入力を待っている。登録の部品を出す(登録の部品は、今の求めをいつも集める)。
// - in_progress: 求めはないが、支払いの受け付けが無効である。作った直後でまだ読み直していないアカウント、
//   情報を提出したあと Stripe が確認している間、Stripe が審査で受け付けを止めているときのどれかで、サイトからは見分けられない(IF-012)。
//   登録が済んだとは言えないため、登録の部品を出す。
export type PayoutState =
  "preparing" | "registered" | "required" | "in_progress";

export function payoutStateOf(producer: {
  stripeAccountId: string | null;
  requirementsDue: boolean;
  paymentsEnabled: boolean;
}): PayoutState {
  if (producer.stripeAccountId === null) {
    return "preparing";
  }
  if (producer.requirementsDue) {
    return "required";
  }
  return producer.paymentsEnabled ? "registered" : "in_progress";
}

// 基本設定のページで、売上の受け取りの行に示す言葉。
export const PAYOUT_STATE_LABEL: Record<PayoutState, string> = {
  preparing: "準備中",
  registered: "登録済み",
  required: "登録が必要です",
  in_progress: "手続き中",
};
