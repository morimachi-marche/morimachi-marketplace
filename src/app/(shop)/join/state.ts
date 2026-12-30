// 出店の申し込みのフォームの状態(SCR-076。Issue #434)。
//   idle: まだ送っていない。
//   accepted: 受け付けた。まだ対応していない申し込みが、同じメールアドレスにあるときも、同じ状態を返す
//             (申し込みがあるかを、送った人に教えないため)。
//   rejected: 人のブラウザからの送信かを、確かめられなかった。
//   closed: 24時間に受け付ける件数を超えた。
//   invalid: 空の欄か、長すぎる欄か、形の正しくないメールアドレスがある。
export type ShopApplicationFormState = {
  status: "idle" | "accepted" | "rejected" | "closed" | "invalid";
};

export const initialShopApplicationFormState: ShopApplicationFormState = {
  status: "idle",
};

export const SHOP_APPLICATION_NAME_MAX_LENGTH = 50;
export const SHOP_APPLICATION_EMAIL_MAX_LENGTH = 254;
export const SHOP_APPLICATION_ITEMS_MAX_LENGTH = 500;
