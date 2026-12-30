// 生産者の一覧(SCR-047)の、招待のフォームの状態。招待を送れたときは、一覧へ移るため、状態は返さない。
//   idle: まだ送っていない。
//   invalid: メールアドレスの形が正しくない。
//   admin_email: 管理者のアカウントのメールアドレスのため、送らなかった(FR-004)。
//   already_producer: 生産者の会員のメールアドレスのため、送らなかった(生産者は会員1人につき1件まで。ENT-005)。
// email は、入れられた値である。誤りを返したときも、入れた値を入力欄に戻すために返す。
export type InvitationFormState =
  | { status: "idle" }
  | { status: "invalid" | "admin_email" | "already_producer"; email: string };

export const initialInvitationFormState: InvitationFormState = {
  status: "idle",
};

// 一覧に戻ったときに示す結果(?result=)。
export const INVITATION_RESULTS = {
  sent: "森びとの招待を送りました。",
  cancelled: "招待を取り消しました。",
  not_open: "この招待は、すでに受けられたか、ほかの画面で取り消されています。",
  admin_email:
    "このメールアドレスは、管理者のアカウントに使われているため、招待を送れません。この招待は受けられないため、取り消してください。",
  already_producer:
    "このメールアドレスの会員は、すでに森びとです。この招待は受けられないため、取り消してください。",
} as const;

export type InvitationResult = keyof typeof INVITATION_RESULTS;

export const PRODUCERS_PATH = "/admin/producers";
// 出店の申し込みの一覧(SCR-077。Issue #434)。
export const SHOP_APPLICATIONS_PATH = `${PRODUCERS_PATH}/applications`;

// 生産者の一覧を、Stripe が支払いの受け付けを止めている生産者だけにしたページ(Issue #484)。ダッシュボードから開く。
export const PAYMENTS_STOPPED_FILTER = "payments_stopped";
export const PAYMENTS_STOPPED_PRODUCERS_PATH = `${PRODUCERS_PATH}?filter=${PAYMENTS_STOPPED_FILTER}`;

// 生産者の詳細(SCR-048)のページ。
export function producerDetailPath(producerId: string): string {
  return `${PRODUCERS_PATH}/${producerId}`;
}

// 生産者の詳細の、率のフォームの状態(FR-015)。率を変えたときは、詳細のページへ移るため、状態は返さない。
//   idle: まだ送っていない。
//   invalid_percent: 0以上100未満、小数2桁までの値でない。
//   unchanged: 今の率と同じため、何も変えなかった。
//   removed: 役割が外れた生産者のため、変えなかった。
//   not_owner: オーナーでないため、変えられなかった。
//   not_found: 記録にない生産者。
// percent は、入れられた値である。入れた値を入力欄に戻すために返す。
export type FeeRateFormState =
  | { status: "idle" }
  | {
      status:
        "invalid_percent" | "unchanged" | "removed" | "not_owner" | "not_found";
      percent: string;
    };

export const initialFeeRateFormState: FeeRateFormState = { status: "idle" };

export const FEE_RATE_MESSAGES = {
  invalid_percent:
    "率は、0以上100未満の数で、小数2桁までにしてください(例: 15、12.5)。",
  unchanged: "今の率と同じため、変えていません。",
  removed: "役割が外れた森びとの率は、変えられません。",
  not_owner: "アプリケーション手数料の率を変えられるのは、オーナーだけです。",
  not_found: "この森びとは見つかりません。",
} as const;

// 2段階認証の手段の登録をすべて消す前の、確かめのページ(FR-234)。
export function secondFactorRemovalPath(producerId: string): string {
  return `${producerDetailPath(producerId)}/second-factors/remove`;
}

// 森びとのページを公開停止にする前、公開停止のページに公開停止を追加する前、公開停止を解除する前の、理由を入れるページ(FR-300、FR-304)。
export function pageHidePath(producerId: string): string {
  return `${producerDetailPath(producerId)}/page-visibility/hide`;
}

export function pageAddHidePath(producerId: string): string {
  return `${producerDetailPath(producerId)}/page-visibility/add`;
}

// 森びとのページの内容を、お客さんと同じ表示で確かめるページ。
export function pagePreviewPath(producerId: string): string {
  return `${producerDetailPath(producerId)}/page-preview`;
}

// hideRecordId は、解除する公開停止(「公開停止にした」記録)の id である。解除は、1件ずつ行う。
export function pageUnhidePath(
  producerId: string,
  hideRecordId: string,
): string {
  return `${producerDetailPath(producerId)}/page-visibility/unhide?hide=${encodeURIComponent(hideRecordId)}`;
}

// 理由のフォームの状態。変えたときと、相手の状態が違ったときは、詳細のページへ移るため、状態は返さない。
//   idle: まだ送っていない。
//   invalid_reason: 理由が空か、長すぎる。reason は、入れられた値である。入れた値を入力欄に戻すために返す。
export type PageHideFormState =
  { status: "idle" } | { status: "invalid_reason"; reason: string };

export const initialPageHideFormState: PageHideFormState = { status: "idle" };

export const PAGE_HIDE_MESSAGES = {
  reason_required: "理由を入力してください。",
  reason_too_long: "長すぎます。短くしてください。",
  removed:
    "役割が外れた森びとのページは、お客さんが開けないため、公開停止にできません。",
  // 公開停止にするページを、すでに公開停止のページで開いたとき。
  already_hidden:
    "この森びとのページは、すでに公開停止です。別の問題があるときは、森びとの詳細から、公開停止を追加してください。",
} as const;

// 詳細のページに戻ったときに示す結果(?result=)。
//   second_factors_removed: 手段の登録をすべて消した(FR-234)。
//   no_second_factors: 確認済みの手段がないため、何も消さなかった。
//   second_factors_not_producer: 役割のある生産者でないため、消さなかった。
//   page_hidden: 森びとのページを公開停止にした(FR-300)。page_hide_added: 公開停止のページに、別の理由の公開停止を追加した。
//   page_duplicate_reason: 同じ理由の、解除していない公開停止があるため、何も変えなかった。
//   page_unhidden: 公開停止を解除し、解除していない公開停止がなくなった(FR-304)。
//   page_unhidden_one: 公開停止を1件、解除したが、ほかの公開停止が残っている。
//   page_not_hidden: 公開停止でなかったため、何も変えなかった。
//   page_already_unhidden: その公開停止は、すでに解除されていたため、何も変えなかった。
//   page_hide_removed: 役割が外れた森びとのため、公開停止にしなかった。
export const PRODUCER_DETAIL_RESULTS = {
  fee_rate_changed: "アプリケーション手数料の率を変えました。",
  second_factors_removed:
    "2段階認証の手段の登録をすべて消し、この森びとのログインをすべて終わらせました。本人には、メールで知らせます。",
  no_second_factors:
    "この森びとには、確認済みの2段階認証の手段がないため、何も消していません。",
  second_factors_not_producer:
    "役割のある森びとではないため、2段階認証の手段の登録は消していません。",
  page_hidden:
    "森びとのページを公開停止にしました。本人には、理由をメールで知らせます。",
  page_hide_added:
    "公開停止を追加しました。本人には、理由をメールで知らせます。",
  page_duplicate_reason:
    "同じ理由の公開停止が、すでにあるため、何も変えていません。",
  page_unhidden:
    "森びとのページの公開停止を解除しました。本人には、理由をメールで知らせます。",
  page_unhidden_one:
    "公開停止を1件、解除しました。ほかの公開停止が残っているため、ページは、お客さんには「準備中」と表示されたままです。本人には、理由をメールで知らせます。",
  page_not_hidden:
    "この森びとのページは、公開停止ではないため、何も変えていません。",
  page_already_unhidden:
    "この公開停止は、すでに解除されているため、何も変えていません。今の状態を、ご確認ください。",
  page_hide_removed: PAGE_HIDE_MESSAGES.removed,
  // 修正が済んでいないことを伝えた結果(Issue #478)。
  page_unresolved_sent:
    "修正が済んでいないことを、森びとに伝えました。本人には、内容をメールで知らせます。",
  page_unresolved_not_reported:
    "この公開停止には、修正の報告がないため、何も伝えていません。今の状態を、ご確認ください。",
  page_unresolved_report_changed:
    "森びとが、もう一度、修正を報告したため、何も伝えていません。内容を確かめ直してください。",
  page_unresolved_removed: "役割が外れた森びとには、伝えられません。",
} as const;

export const SECOND_FACTOR_REMOVAL_MESSAGES = {
  removed: "役割が外れた森びとの、2段階認証の手段の登録は消せません。",
} as const;

// 修正が済んでいないことを伝える前の、内容を入れるページ(Issue #478)。伝える公開停止の記録の id を、?hide= で渡す。
export function pageUnresolvedPath(
  producerId: string,
  hideRecordId: string,
): string {
  return `${producerDetailPath(producerId)}/page-visibility/unresolved?hide=${encodeURIComponent(hideRecordId)}`;
}

// ダッシュボード(SCR-046)の件数から開いたときの、ページの修正の報告があった森びとだけの一覧(Issue #478)。
export const PAGE_FIX_REPORTED_FILTER = "page_fix_reported";
export const PAGE_FIX_REPORTED_PRODUCERS_PATH = `${PRODUCERS_PATH}?filter=${PAGE_FIX_REPORTED_FILTER}`;
