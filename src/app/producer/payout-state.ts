// 売上の受け取り(SCR-040、SCR-041)の状態(Issue #481)。サイトが最後に Stripe から読み直した値(ENT-005)から決める。
// 支払いの受け付けが有効なら、登録は済んでいる。登録した情報の確認と変更の部品(アカウントの管理)を出す。
// - registered: Stripe の求めがない。
// - update_required: 登録のあとに、Stripe が追加の情報を求めている。アカウントの管理の部品は、今の求めを集める
//   (Stripe の公式ページ「Account management」)。登録の部品に替えないのは、求めがある間も、銀行口座を変えられるようにするためである。
// 支払いの受け付けが無効なら、登録が済んだとは言えないため、登録の部品を出す。
// - preparing: Stripe のアカウントがまだない(TRN-034 の下の注記)。部品は置けない。
// - required: Stripe が生産者の入力を待っている。
// - in_progress: 求めはない。作った直後でまだ読み直していないアカウント、情報を提出したあと Stripe が確認している間、
//   Stripe が審査で受け付けを止めているときのどれかで、サイトからは見分けられない(IF-012)。
export type PayoutState =
  "preparing" | "registered" | "update_required" | "required" | "in_progress";

export function payoutStateOf(producer: {
  stripeAccountId: string | null;
  requirementsDue: boolean;
  paymentsEnabled: boolean;
}): PayoutState {
  if (producer.stripeAccountId === null) {
    return "preparing";
  }
  if (producer.paymentsEnabled) {
    return producer.requirementsDue ? "update_required" : "registered";
  }
  return producer.requirementsDue ? "required" : "in_progress";
}

// 基本設定のページで、売上の受け取りの行に示す言葉。
export const PAYOUT_STATE_LABEL: Record<PayoutState, string> = {
  preparing: "準備中",
  registered: "登録済み",
  update_required: "追加の情報が必要です",
  required: "登録が必要です",
  in_progress: "手続き中",
};
