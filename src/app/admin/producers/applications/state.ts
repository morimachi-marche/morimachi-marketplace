// 出店の申し込みの一覧(SCR-077。Issue #434)に戻ったときに示す、操作の結果(?result=)。
//   invited: 招待を送った。declined: 招待しないことを記録した。
//   already_handled: ほかの画面で、すでに対応していた。
//   not_found: 記録にない(残す期間を過ぎて、消えた申し込みを含む)。
//   admin_email、already_producer: 招待を送れなかった。申し込みは、まだ対応していないまま残る。
export const SHOP_APPLICATION_RESULTS = {
  invited: "招待を送りました。",
  declined: "招待しない申し込みにしました。相手には、何も届きません。",
  already_handled: "この申し込みは、すでに対応済みです。",
  not_found: "この申し込みは、残す期間を過ぎて、消えています。",
  admin_email:
    "このメールアドレスは、管理者のアカウントに使われているため、招待を送れません。この申し込みは、「招待しない」を押してください。",
  already_producer:
    "このメールアドレスの会員は、すでに森びとです。この申し込みは、「招待しない」を押してください。",
} as const;

export type ShopApplicationResult = keyof typeof SHOP_APPLICATION_RESULTS;
