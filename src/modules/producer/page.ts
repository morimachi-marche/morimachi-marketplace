import type { SupabaseClient } from "@supabase/supabase-js";

import { normalizeNewlines } from "@/lib/newlines";
import type { Database } from "@/lib/supabase/database.types";
import { characterLength } from "@/lib/text-length";

import {
  normalizePageLink,
  PAGE_LINK_FIELDS,
  type PageLinkField,
} from "./page-links";
import {
  DISPLAY_NAME_MAX_LENGTH,
  isProducerId,
  type ProducerProfileDeps,
  type PublicProducerProfileDeps,
} from "./profile";

// 生産者のページの情報(Issue #365)。ページに載せること(FR-014、FR-289、FR-290、FR-332)、店の情報(FR-292)、
// SNS とウェブサイトのリンク(FR-293)。表示名だけは、公開の情報の表(producer_profiles)に置く。ほかは producer_pages に置く。
// 公開の条件(FR-294)がそろったページの行だけを、だれでも読める。準備中のページの行は、データベースの行ごとの決まりで、
// その生産者と管理者だけが読める。
// 入力の確かめは、ここと、データベースの表の決まり(check)の両方で行う(SYS-017)。長さと形は、2つで同じにする。

type Db = SupabaseClient<Database>;

export const INTRODUCTION_MAX_LENGTH = 2000;
export const OFFERINGS_MAX_LENGTH = 30;
export const SHOP_ADDRESS_MAX_LENGTH = 100;
export const BUSINESS_HOURS_MAX_LENGTH = 100;
export const CLOSED_DAYS_MAX_LENGTH = 50;

export type ProducerPage = {
  introduction: string | null;
  // 売っているもの(FR-332)。
  offerings: string | null;
  coverPhotoPath: string | null;
  profilePhotoPath: string | null;
  shopAddress: string | null;
  businessHours: string | null;
  closedDays: string | null;
  // どれも https:// で始まる URL。
  links: Record<PageLinkField, string | null>;
  // 管理者が非公開にした日時(FR-300)。非公開にしていないときは null。だれでも読める行(公開しているページ)では、いつも null である。
  hiddenAt: string | null;
};

// 生産者のページの情報を、その人のログインの状態で読む。準備中のページは、その生産者と管理者だけが読める。
export async function getProducerPage(
  deps: ProducerProfileDeps,
  accessToken: string,
  producerId: string,
): Promise<ProducerPage | null> {
  return readProducerPage(deps.createUserClient(accessToken), producerId);
}

// 生産者のページの情報を、ログインしていない人の立場で読む(SCR-010)。公開していないページ(準備中、管理者が非公開にした、
// 役割が外れた生産者、記録にない生産者)は、行ごとの決まりで読めないため、null を返す(FR-294、FR-301、FR-163)。
export async function getPublicProducerPage(
  deps: PublicProducerProfileDeps,
  producerId: string,
): Promise<ProducerPage | null> {
  return isProducerId(producerId)
    ? readProducerPage(deps.createPublicClient(), producerId)
    : null;
}

async function readProducerPage(
  db: Db,
  producerId: string,
): Promise<ProducerPage | null> {
  const { data, error } = await db
    .from("producer_pages")
    .select(
      "introduction, offerings, cover_photo_path, profile_photo_path, shop_address, business_hours, closed_days, instagram_url, line_url, x_url, facebook_url, website_url, hidden_at",
    )
    .eq("producer_id", producerId)
    .maybeSingle();
  if (error) {
    throw error;
  }
  return (
    data && {
      introduction: data.introduction,
      offerings: data.offerings,
      coverPhotoPath: data.cover_photo_path,
      profilePhotoPath: data.profile_photo_path,
      shopAddress: data.shop_address,
      businessHours: data.business_hours,
      closedDays: data.closed_days,
      links: {
        instagram: data.instagram_url,
        line: data.line_url,
        x: data.x_url,
        facebook: data.facebook_url,
        website: data.website_url,
      },
      hiddenAt: data.hidden_at,
    }
  );
}

// 公開の条件(FR-294)のうち、足りない項目を、画面の欄の順に返す。空なら、ページは公開されている。
// 決まりは、データベースの関数 private.producer_page_is_public と同じにする。
export const PAGE_PUBLISH_FIELDS = [
  "displayName",
  "offerings",
  "coverPhotoPath",
  "profilePhotoPath",
  "introduction",
] as const;
export type PagePublishField = (typeof PAGE_PUBLISH_FIELDS)[number];

// 生産者のページの状態。hidden: 管理者が非公開にしている(FR-301)。public: 公開している。preparing: 公開の条件が足りない。
// 非公開のページは、公開の条件がそろっていても、そろっていなくても、hidden である。
export type ProducerPageState = "public" | "preparing" | "hidden";

export function producerPageState(
  displayName: string | null,
  page: Pick<
    ProducerPage,
    | "introduction"
    | "offerings"
    | "coverPhotoPath"
    | "profilePhotoPath"
    | "hiddenAt"
  >,
): ProducerPageState {
  if (page.hiddenAt !== null) {
    return "hidden";
  }
  return missingForPublicPage(displayName, page).length === 0
    ? "public"
    : "preparing";
}

export function missingForPublicPage(
  displayName: string | null,
  page: Pick<
    ProducerPage,
    "introduction" | "offerings" | "coverPhotoPath" | "profilePhotoPath"
  >,
): PagePublishField[] {
  const values = { ...page, displayName };
  return PAGE_PUBLISH_FIELDS.filter((field) => values[field] === null);
}

export type PageInputError =
  | "too_long"
  | "photo_missing"
  | "instagram_invalid"
  | "line_invalid"
  | "x_invalid"
  | "facebook_invalid"
  | "website_invalid";

type PageValidation<Field extends string, Value> =
  | { ok: true; value: Value }
  | { ok: false; errors: Partial<Record<Field, PageInputError>> };

export type PageField =
  | "displayName"
  | "offerings"
  | "introduction"
  | "coverPhotoPath"
  | "profilePhotoPath";
export type PageInput = Record<PageField, string>;
export type PageValue = Record<PageField, string | null>;

// ページに載せることの入力を確かめる。どれも、入れなくてよい(空にすると、空で保存する。公開の条件の項目を空にすると、準備中になる)。
// 画像の場所は、形を確かめない。自分が送った画像かは、データベースが確かめる。
export function validatePage(
  input: PageInput,
): PageValidation<PageField, PageValue> {
  const errors: Partial<Record<PageField, PageInputError>> = {};
  const value: PageValue = {
    displayName: oneLine(input, "displayName", DISPLAY_NAME_MAX_LENGTH, errors),
    offerings: oneLine(input, "offerings", OFFERINGS_MAX_LENGTH, errors),
    // 紹介文は、改行を残す。改行は LF にそろえ、画面の文字数と同じく、1文字と数える。
    introduction: optionalText(
      normalizeNewlines(input.introduction),
      "introduction",
      INTRODUCTION_MAX_LENGTH,
      errors,
    ),
    coverPhotoPath: input.coverPhotoPath || null,
    profilePhotoPath: input.profilePhotoPath || null,
  };
  return Object.keys(errors).length > 0
    ? { ok: false, errors }
    : { ok: true, value };
}

export type ShopField =
  "shopAddress" | "businessHours" | "closedDays" | PageLinkField;
export type ShopInput = Record<ShopField, string>;
export type ShopValue = Record<ShopField, string | null>;

// 店の情報と、SNS とウェブサイトの入力を確かめ、リンクを URL に直す(FR-292、FR-293)。どれも、入れなくてよい。
export function validateShop(
  input: ShopInput,
): PageValidation<ShopField, ShopValue> {
  const errors: Partial<Record<ShopField, PageInputError>> = {};
  const value: ShopValue = {
    shopAddress: oneLine(input, "shopAddress", SHOP_ADDRESS_MAX_LENGTH, errors),
    businessHours: oneLine(
      input,
      "businessHours",
      BUSINESS_HOURS_MAX_LENGTH,
      errors,
    ),
    closedDays: oneLine(input, "closedDays", CLOSED_DAYS_MAX_LENGTH, errors),
    instagram: null,
    line: null,
    x: null,
    facebook: null,
    website: null,
  };
  for (const field of PAGE_LINK_FIELDS) {
    const url = normalizePageLink(field, input[field]);
    if (url === undefined) {
      errors[field] = `${field}_invalid`;
    } else {
      value[field] = url;
    }
  }
  return Object.keys(errors).length > 0
    ? { ok: false, errors }
    : { ok: true, value };
}

// 1行の欄。ブラウザーの1行の欄では改行は入らないが、送られた値に改行があれば、空白に直す。
function oneLine<Field extends string>(
  input: Record<Field, string>,
  field: Field,
  maxLength: number,
  errors: Partial<Record<Field, PageInputError>>,
): string | null {
  return optionalText(
    input[field].replace(/[\r\n]+/g, " "),
    field,
    maxLength,
    errors,
  );
}

function optionalText<Field extends string>(
  value: string,
  field: Field,
  maxLength: number,
  errors: Partial<Record<Field, PageInputError>>,
): string | null {
  const trimmed = value.trim();
  if (characterLength(trimmed) > maxLength) {
    errors[field] = "too_long";
  }
  return trimmed === "" ? null : trimmed;
}

// 保存の結果。データベースの関数の返す値と同じである。
//   saved: 保存した。
//   invalid: データベースの決まりに合わなかった(ほかの生産者の画像の場所を送られたときなど)。
//   cover_photo_missing、profile_photo_missing: 新しく登録する画像が、ファイルの保存にない(送ってから時間がたって消えたなど)。
//   not_producer: ログインを終えた、役割が外れていない生産者でない。
const SAVE_PAGE_RESULTS = [
  "saved",
  "invalid",
  "cover_photo_missing",
  "profile_photo_missing",
  "not_producer",
] as const;
export type SavePageResult = (typeof SAVE_PAGE_RESULTS)[number];

function toSaveResult(value: string): SavePageResult {
  const result = SAVE_PAGE_RESULTS.find((known) => known === value);
  if (!result) {
    throw new Error(`ページの情報の保存の結果が正しくありません: ${value}`);
  }
  return result;
}

// ページに載せることを保存する。空の項目は渡さず、データベースで空にする。
export async function savePage(
  deps: ProducerProfileDeps,
  accessToken: string,
  value: PageValue,
): Promise<SavePageResult> {
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("producer_save_page_content", {
      p_display_name: value.displayName ?? undefined,
      p_offerings: value.offerings ?? undefined,
      p_introduction: value.introduction ?? undefined,
      p_cover_photo_path: value.coverPhotoPath ?? undefined,
      p_profile_photo_path: value.profilePhotoPath ?? undefined,
    });
  if (error) {
    throw error;
  }
  return toSaveResult(data);
}

// 店の情報と、SNS とウェブサイトのリンクを保存する。空の項目は渡さず、データベースで空にする。
export async function saveShop(
  deps: ProducerProfileDeps,
  accessToken: string,
  value: ShopValue,
): Promise<SavePageResult> {
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("producer_save_shop", {
      p_shop_address: value.shopAddress ?? undefined,
      p_business_hours: value.businessHours ?? undefined,
      p_closed_days: value.closedDays ?? undefined,
      p_instagram_url: value.instagram ?? undefined,
      p_line_url: value.line ?? undefined,
      p_x_url: value.x ?? undefined,
      p_facebook_url: value.facebook ?? undefined,
      p_website_url: value.website ?? undefined,
    });
  if (error) {
    throw error;
  }
  return toSaveResult(data);
}
