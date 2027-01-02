import type {
  LegalNoticeField,
  LegalNoticeInput,
  PageField,
  PageInput,
  PageInputError,
  PagePublishField,
  ProfileInputError,
  ShippingOriginField,
  ShippingOriginInput,
  ShopField,
  ShopInput,
  YamatoCreditContractField,
  YamatoCreditContractInput,
} from "@/modules/producer";

// 生産者の情報の画面(SCR-039)のフォームの状態。5つのフォームで使う。
//   idle: まだ送っていない。
//   invalid: 入力に誤りがある。errors に、項目ごとの誤りが入る。
// input は、入れられた値である。誤りを返したときも、入れた値を入力欄に戻すために返す。
// 保存できたときは、同じページへ移り直して結果を示すため、状態は返さない。
export type ProfileFormError = ProfileInputError | PageInputError;

export type ProfileFormState<Field extends string, Input> =
  | { status: "idle" }
  | {
      status: "invalid";
      errors: Partial<Record<Field, ProfileFormError>>;
      input: Input;
    };

export type LegalNoticeFormState = ProfileFormState<
  LegalNoticeField,
  LegalNoticeInput
>;
export type PageFormState = ProfileFormState<PageField, PageInput>;
export type PageFormError = Partial<Record<PageField, ProfileFormError>>;
export type ShopFormState = ProfileFormState<ShopField, ShopInput>;
export type ShippingOriginFormState = ProfileFormState<
  ShippingOriginField,
  ShippingOriginInput
>;
export type YamatoCreditContractFormState = ProfileFormState<
  YamatoCreditContractField,
  YamatoCreditContractInput
>;

// 店の休みのフォーム(Issue #509)。欄ごとの誤りはない。
export type ShopClosuresFormState = { status: "idle" | "invalid" };

export const initialProfileFormState = { status: "idle" } as const;

// 保存したあとに示す結果(?result=)。
export const PROFILE_RESULTS = {
  legal_notice_saved: "特定商取引法に基づく表記を保存しました。",
  page_saved: "プロフィールを保存しました。",
  page_published: "ページを公開しました。",
  page_unpublished:
    "ページを準備中にしました。お客さんには「準備中」と表示されます。",
  page_publish_missing:
    "入っていない項目があるため、公開できませんでした。下の項目を入力して保存してください。",
  shop_saved: "店の情報と SNS を保存しました。",
  shop_closures_saved: "店の休みを保存しました。",
  page_fix_reported: "森町マルシェに修正を報告しました。確認をお待ちください。",
  shipping_origin_saved: "発送元の都道府県を保存しました。",
  yamato_credit_contract_saved:
    "ヤマト運輸との掛売り契約の有無を保存しました。",
} as const;

export type ProfileResult = keyof typeof PROFILE_RESULTS;

export const PROFILE_PATH = "/producer/profile";
// 森びとが、自分のページを、お客さんと同じ表示で確かめるページ(FR-336)。
export const PAGE_PREVIEW_PATH = "/producer/profile/preview";
// 森びとのページの状態と、公開の操作を示す場所。プレビューから戻るときに、ここに移る。
export const PAGE_STATUS_ID = "producer-page-status";

// ページに載せることの欄の名前。画面の並びの順に書く(誤りの帯に、この順で並べる)。
export const PAGE_LABELS: Record<PageField, string> = {
  displayName: "表示名",
  offerings: "売っているもの",
  coverPhotoPath: "カバー画像",
  profilePhotoPath: "プロフィール画像",
  introduction: "紹介文",
};

export const PAGE_FORM_ID = "producer-page-content";

// 公開に足りない項目を、欄へのリンクにする。
export function missingFieldLinks(missing: PagePublishField[]) {
  return missing.map((field) => ({
    id: `${PAGE_FORM_ID}-${field}`,
    label: PAGE_LABELS[field],
  }));
}

// 入力の誤りの文。5つのフォームで同じにする。
export function profileErrorMessage(error: ProfileFormError): string {
  switch (error) {
    case "required":
      return "入力してください。";
    case "too_long":
      return "長すぎます。短くしてください。";
    case "seller_type_invalid":
      return "個人か法人かを選んでください。";
    case "phone_invalid":
      return "電話番号は、0で始まる10桁か11桁の数字で入れてください。";
    case "postal_code_invalid":
      return "郵便番号は、7桁の数字で入れてください。";
    case "prefecture_invalid":
      return "都道府県を選んでください。";
    case "choice_required":
      return "どちらかを選んでください。";
    case "required_while_public":
      return "公開中のページでは、空にできません。空にするときは、先に「準備中にする」を押してください。";
    case "photo_missing":
      return "画像の保存の期限が過ぎました。もう一度、画像を選んでください。";
    case "instagram_invalid":
      return "Instagram のユーザーネームか、プロフィールの URL を入れてください。";
    case "line_invalid":
      return "LINE 公式アカウントの ID(@ で始まる)か、友だち追加の URL を入れてください。";
    case "x_invalid":
      return "X のユーザー名か、プロフィールの URL を入れてください。";
    case "facebook_invalid":
      return "Facebook のページの URL(https://www.facebook.com/ で始まる)を入れてください。";
    case "website_invalid":
      return "https:// で始まる URL を入れてください。";
  }
}
