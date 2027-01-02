"use server";

import { redirect } from "next/navigation";

import { getLoggedInMember } from "@/lib/current-member";
import {
  type LegalNoticeInput,
  PAGE_PUBLISH_FIELDS,
  type PageInput,
  publishProducerPage,
  reportProducerPageHideFix,
  saveProducerLegalNotice,
  saveProducerPage,
  saveProducerShippingOrigin,
  saveProducerShop,
  saveProducerYamatoCreditContract,
  type SavePageResult,
  saveShopClosures,
  type ShippingOriginInput,
  type ShopInput,
  unpublishProducerPage,
  validateLegalNotice,
  validatePage,
  validateShippingOrigin,
  validateShop,
  validateYamatoCreditContract,
  type YamatoCreditContractInput,
} from "@/modules/producer";

import {
  type LegalNoticeFormState,
  type PageFormError,
  type PageFormState,
  PROFILE_PATH,
  type ProfileResult,
  type ShippingOriginFormState,
  type ShopClosuresFormState,
  type ShopFormState,
  type YamatoCreditContractFormState,
} from "./state";

// 生産者の情報の画面(SCR-039)の入口。入力を確かめ、モジュールを呼ぶだけにする(SYS-050)。
// 状態を変える操作は、送り元を確かめる Server Actions で受ける(AUTH-002)。
// ログインを終えた、役割が外れていない生産者かは、書き込みのデータベースの関数が、その人のログインの状態で確かめる
// (AUTH-030、AUTH-039)。ログインしていないときと、生産者でないときは、このページを開き直し、ページの確かめ
// (requireProducer)に、行き先(ログインのページ、2段階認証の確認、ページがないことの表示)を任せる。
// 保存できたときも、このページを開き直し、結果を示す。

export async function saveLegalNoticeAction(
  _previous: LegalNoticeFormState,
  formData: FormData,
): Promise<LegalNoticeFormState> {
  const input: LegalNoticeInput = {
    sellerType: text(formData.get("sellerType")),
    sellerName: text(formData.get("sellerName")),
    representativeName: text(formData.get("representativeName")),
    postalCode: text(formData.get("postalCode")),
    prefectureCode: text(formData.get("prefectureCode")),
    addressLine: text(formData.get("addressLine")),
    building: text(formData.get("building")),
    phone: text(formData.get("phone")),
  };
  const accessToken = await accessTokenOrReopen();
  const validation = validateLegalNotice(input);
  if (!validation.ok) {
    return { status: "invalid", errors: validation.errors, input };
  }
  return finish(
    await saveProducerLegalNotice(accessToken, validation.value),
    "legal_notice_saved",
    input,
  );
}

export async function savePageAction(
  _previous: PageFormState,
  formData: FormData,
): Promise<PageFormState> {
  const input: PageInput = {
    displayName: text(formData.get("displayName")),
    offerings: text(formData.get("offerings")),
    introduction: text(formData.get("introduction")),
    coverPhotoPath: text(formData.get("coverPhotoPath")),
    profilePhotoPath: text(formData.get("profilePhotoPath")),
  };
  const accessToken = await accessTokenOrReopen();
  const validation = validatePage(input);
  if (!validation.ok) {
    return { status: "invalid", errors: validation.errors, input };
  }
  const result = await saveProducerPage(accessToken, validation.value);
  // 選んだ画像が、送ってから時間がたって使えなくなったとき。どちらの画像かを示し、選び直してもらう。
  if (result === "cover_photo_missing" || result === "profile_photo_missing") {
    const field =
      result === "cover_photo_missing" ? "coverPhotoPath" : "profilePhotoPath";
    return { status: "invalid", errors: { [field]: "photo_missing" }, input };
  }
  // 公開中のページで、公開の項目を空にしたとき(FR-294)。空にした欄に、理由を示す。
  if (result === "public_field_required") {
    const errors: PageFormError = {};
    for (const field of PAGE_PUBLISH_FIELDS) {
      if (validation.value[field] === null) {
        errors[field] = "required_while_public";
      }
    }
    return { status: "invalid", errors, input };
  }
  return finish(result, "page_saved", input);
}

// 自分のページを公開する(FR-334)。だれのページかは、データベースが、ログインの状態から決める。
// 終えたら、この画面を開き直し、ページの状態を示す場所に、結果を示す(結果が画面の外にあれば、見える所まで画面を動かす。SubmitResult)。
// 項目が足りないとき(画面は、押せないようにしている)は、そのことを示す。
// 管理者が公開停止にしているとき(画面は、ボタンを出していない)と、すでに公開しているときは、今の状態を示すだけにする。
export async function publishPageAction(): Promise<void> {
  const accessToken = await accessTokenOrReopen();
  const result = await publishProducerPage(accessToken);
  switch (result.status) {
    case "published":
      redirect(pageStatusPath("page_published"));
    case "missing":
      redirect(pageStatusPath("page_publish_missing"));
    case "already_public":
    case "hidden":
      redirect(PROFILE_PATH);
    case "not_producer":
      redirect(PROFILE_PATH);
  }
}

// 公開中の自分のページを、準備中に戻す(FR-335)。終えたら、この画面を開き直し、ページの状態を示す場所に、結果を示す。
export async function unpublishPageAction(): Promise<void> {
  const accessToken = await accessTokenOrReopen();
  const result = await unpublishProducerPage(accessToken);
  switch (result) {
    case "unpublished":
      redirect(pageStatusPath("page_unpublished"));
    case "not_public":
    case "hidden":
      redirect(PROFILE_PATH);
    case "not_producer":
      redirect(PROFILE_PATH);
  }
}

// 公開停止のページの修正を、森町マルシェに報告する(Issue #478。FR-355)。だれのページかは、データベースが、ログインの状態から決める。
// 報告は、画面が示していた公開停止にだけ記録する。終えたら、この画面を開き直し、報告のボタンのすぐ上に、結果を示す。
// 示していた公開停止が、すべて解除されていたとき(画面は、もうボタンを出さない)は、今の状態を示すだけにする。
export async function reportPageFixAction(formData: FormData): Promise<void> {
  const shownHideIds = formData
    .getAll("shownHideId")
    .filter((value): value is string => typeof value === "string");
  const accessToken = await accessTokenOrReopen();
  const result = await reportProducerPageHideFix(accessToken, shownHideIds);
  switch (result) {
    case "reported":
      redirect(pageStatusPath("page_fix_reported"));
    case "not_hidden":
    case "not_producer":
      redirect(PROFILE_PATH);
  }
}

function pageStatusPath(result: ProfileResult): string {
  return `${PROFILE_PATH}?result=${result}`;
}

export async function saveShopAction(
  _previous: ShopFormState,
  formData: FormData,
): Promise<ShopFormState> {
  const input: ShopInput = {
    shopAddress: text(formData.get("shopAddress")),
    businessHours: text(formData.get("businessHours")),
    instagram: text(formData.get("instagram")),
    line: text(formData.get("line")),
    x: text(formData.get("x")),
    facebook: text(formData.get("facebook")),
    website: text(formData.get("website")),
  };
  const accessToken = await accessTokenOrReopen();
  const validation = validateShop(input);
  if (!validation.ok) {
    return { status: "invalid", errors: validation.errors, input };
  }
  return finish(
    await saveProducerShop(accessToken, validation.value),
    "shop_saved",
    input,
  );
}

// 店の休みを、画面で選ばれているとおりに保存する(Issue #509)。
export async function saveShopClosuresAction(
  _previous: ShopClosuresFormState,
  formData: FormData,
): Promise<ShopClosuresFormState> {
  const accessToken = await accessTokenOrReopen();
  const result = await saveShopClosures(accessToken, {
    weekdays: formData.getAll("weekday").map(text),
    dates: formData.getAll("closedDate").map(text),
  });
  switch (result) {
    case "saved":
      redirect(`${PROFILE_PATH}?result=shop_closures_saved`);
    case "not_producer":
      redirect(PROFILE_PATH);
    // 画面からは起きない値(書き換えた値)のとき。入力を消さずに、誤りを示す。
    case "invalid":
      return { status: "invalid" };
  }
}

export async function saveShippingOriginAction(
  _previous: ShippingOriginFormState,
  formData: FormData,
): Promise<ShippingOriginFormState> {
  const input: ShippingOriginInput = {
    prefectureCode: text(formData.get("prefectureCode")),
  };
  const accessToken = await accessTokenOrReopen();
  const validation = validateShippingOrigin(input);
  if (!validation.ok) {
    return { status: "invalid", errors: validation.errors, input };
  }
  return finish(
    await saveProducerShippingOrigin(accessToken, validation.value),
    "shipping_origin_saved",
    input,
  );
}

export async function saveYamatoCreditContractAction(
  _previous: YamatoCreditContractFormState,
  formData: FormData,
): Promise<YamatoCreditContractFormState> {
  const input: YamatoCreditContractInput = {
    hasContract: text(formData.get("hasContract")),
  };
  const accessToken = await accessTokenOrReopen();
  const validation = validateYamatoCreditContract(input);
  if (!validation.ok) {
    return { status: "invalid", errors: validation.errors, input };
  }
  return finish(
    await saveProducerYamatoCreditContract(accessToken, validation.value),
    "yamato_credit_contract_saved",
    input,
  );
}

async function accessTokenOrReopen(): Promise<string> {
  const member = await getLoggedInMember();
  if (!member) {
    redirect(PROFILE_PATH);
  }
  return member.accessToken;
}

// saved のときは、結果を示すページへ移る。not_producer のときは、ページを開き直す(上の注記)。
// invalid は、Next.js の確かめを通ったあとでは起きない(データベースの決まりと同じ確かめをしているため)。
// 起きたときは、入力を消さずに、誤りとしてフォームに戻す(項目は分からないため、項目ごとの誤りは付けない)。
function finish<Input>(
  result: SavePageResult,
  saved: ProfileResult,
  input: Input,
): { status: "invalid"; errors: Record<never, never>; input: Input } {
  switch (result) {
    case "saved":
      redirect(`${PROFILE_PATH}?result=${saved}`);
    case "not_producer":
      redirect(PROFILE_PATH);
    case "invalid":
    case "cover_photo_missing":
    case "profile_photo_missing":
    case "public_field_required":
      return { status: "invalid", errors: {}, input };
  }
}

function text(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}
