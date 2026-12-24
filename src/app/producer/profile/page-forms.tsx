"use client";

import { useActionState, useState } from "react";

import { Field, fieldDescribedBy } from "@/components/field";
import { submitWithoutReset } from "@/components/form-submit";
import { Textarea } from "@/components/textarea";
import { characterLength } from "@/lib/text-length";
import type {
  PageField,
  PageInput,
  ShopField,
  ShopInput,
} from "@/modules/producer";

import { savePageAction, saveShopAction } from "./actions";
import {
  FormResult,
  remainingErrors,
  SubmitButton,
  TextField,
} from "./form-parts";
import { createProducerPhotoUploadAction } from "./photo-actions";
import { type PagePhoto, PagePhotoField } from "./page-photo-field";
import {
  initialProfileFormState,
  PAGE_FORM_ID,
  PAGE_LABELS,
  profileErrorMessage,
} from "./state";

// 生産者の情報の画面(SCR-039)のうち、生産者のページのフォーム。ページに載せること(FR-014、FR-289、FR-290、FR-332)と、
// 店の情報と SNS(FR-292、FR-293)を、別々に保存する。形は、profile-forms.tsx のフォームと同じである。

export type PageFormLimits = {
  displayNameMaxLength: number;
  offeringsMaxLength: number;
  introductionMaxLength: number;
  shopAddressMaxLength: number;
  businessHoursMaxLength: number;
  closedDaysMaxLength: number;
};

export type PagePhotos = {
  cover: PagePhoto | null;
  profile: PagePhoto | null;
};

export function PageForm({
  initial,
  initialPhotos,
  limits,
  savedMessage,
}: {
  initial: Pick<PageInput, "displayName" | "offerings" | "introduction">;
  initialPhotos: PagePhotos;
  limits: PageFormLimits;
  savedMessage: string | null;
}) {
  const [state, formAction, pending] = useActionState(
    savePageAction,
    initialProfileFormState,
  );
  const [texts, setTexts] = useState(initial);
  const [photos, setPhotos] = useState(initialPhotos);
  const [opened] = useState({ texts, photos });
  const [uploading, setUploading] = useState({ cover: false, profile: false });
  const values: PageInput = {
    ...texts,
    coverPhotoPath: photos.cover?.path ?? "",
    profilePhotoPath: photos.profile?.path ?? "",
  };
  const errors = remainingErrors(state, values);
  const error = (field: PageField) =>
    errors[field] ? profileErrorMessage(errors[field]) : undefined;
  const update = (field: keyof typeof texts, value: string) =>
    setTexts((current) => ({ ...current, [field]: value }));
  const id = (field: PageField) => `${PAGE_FORM_ID}-${field}`;
  const changed = texts !== opened.texts || photos !== opened.photos;

  return (
    <form
      action={formAction}
      onSubmit={submitWithoutReset(formAction)}
      className="space-y-6"
      noValidate
    >
      <TextField
        id={id("displayName")}
        name="displayName"
        label={PAGE_LABELS.displayName}
        hint="お客さんに見せる名前です。お店の名前や、あなたの名前を入れます。"
        autoComplete="off"
        maxLength={limits.displayNameMaxLength}
        optional
        value={texts.displayName}
        error={errors.displayName}
        onChange={(value) => update("displayName", value)}
      />
      <TextField
        id={id("offerings")}
        name="offerings"
        label={PAGE_LABELS.offerings}
        hint={`${limits.offeringsMaxLength}文字まで。例: 自家焙煎のコーヒー豆、ドリップバッグ`}
        autoComplete="off"
        maxLength={limits.offeringsMaxLength}
        optional
        value={texts.offerings}
        error={errors.offerings}
        onChange={(value) => update("offerings", value)}
      />
      <PagePhotoField
        id={id("coverPhotoPath")}
        name="coverPhotoPath"
        label={PAGE_LABELS.coverPhotoPath}
        hint="ページのいちばん上に、大きく出ます。スマートフォンで撮った写真で大丈夫です。売っているものが伝わる写真を選んでください。スマートフォンを横にして撮ると、きれいに収まります。10MB まで。"
        shape="cover"
        photo={photos.cover}
        onChange={(cover) => setPhotos((current) => ({ ...current, cover }))}
        onUploadingChange={(cover) =>
          setUploading((current) => ({ ...current, cover }))
        }
        createUpload={createProducerPhotoUploadAction}
        error={error("coverPhotoPath")}
      />
      <PagePhotoField
        id={id("profilePhotoPath")}
        name="profilePhotoPath"
        label={PAGE_LABELS.profilePhotoPath}
        hint="森びとの一覧と、商品のカードに出ます。顔の写真でなくても、店の写真やロゴでかまいません。森びとの一覧では正方形に、ほかでは丸く切り抜いて出ます。10MB まで。"
        shape="round"
        photo={photos.profile}
        onChange={(profile) =>
          setPhotos((current) => ({ ...current, profile }))
        }
        onUploadingChange={(profile) =>
          setUploading((current) => ({ ...current, profile }))
        }
        createUpload={createProducerPhotoUploadAction}
        error={error("profilePhotoPath")}
      />
      <Field
        id={id("introduction")}
        label={PAGE_LABELS.introduction}
        count={{
          length: characterLength(texts.introduction),
          max: limits.introductionMaxLength,
        }}
        error={error("introduction")}
      >
        <Textarea
          id={id("introduction")}
          name="introduction"
          rows={6}
          maxLength={limits.introductionMaxLength}
          value={texts.introduction}
          onChange={(event) => update("introduction", event.target.value)}
          aria-invalid={errors.introduction !== undefined}
          aria-describedby={fieldDescribedBy(id("introduction"), {
            count: true,
            error: errors.introduction,
          })}
        />
      </Field>
      <FormResult
        pending={pending}
        state={state}
        errors={errors}
        labels={PAGE_LABELS}
        idPrefix={PAGE_FORM_ID}
        savedMessage={changed ? null : savedMessage}
      />
      <SubmitButton
        pending={pending}
        disabled={uploading.cover || uploading.profile}
        label="プロフィールを保存する"
      />
    </form>
  );
}

const SHOP_LABELS: Record<ShopField, string> = {
  shopAddress: "店の所在地",
  businessHours: "営業時間",
  closedDays: "定休日",
  instagram: "Instagram",
  line: "LINE 公式アカウント",
  x: "X",
  facebook: "Facebook",
  website: "ウェブサイト",
};

const SHOP_HINTS: Record<ShopField, string> = {
  shopAddress: "お客さんに来てもらう店の場所。例: 静岡県周智郡森町森1-1",
  businessHours: "例: 10:00〜17:00",
  closedDays: "例: 水曜日、第3日曜日",
  instagram: "ユーザーネームか、プロフィールの URL。例: morimachi_coffee",
  line: "@ で始まる ID か、友だち追加の URL。個人の LINE の ID は載せられません。",
  x: "ユーザー名か、プロフィールの URL。例: morimachi_coffee",
  facebook: "ページの URL。例: https://www.facebook.com/morimachi.coffee",
  website: "https:// で始まる URL。",
};

export function ShopForm({
  initial,
  limits,
  savedMessage,
}: {
  initial: ShopInput;
  limits: PageFormLimits;
  savedMessage: string | null;
}) {
  const [state, formAction, pending] = useActionState(
    saveShopAction,
    initialProfileFormState,
  );
  const [values, setValues] = useState(initial);
  const [opened] = useState(values);
  const errors = remainingErrors(state, values);
  const maxLengths: Partial<Record<ShopField, number>> = {
    shopAddress: limits.shopAddressMaxLength,
    businessHours: limits.businessHoursMaxLength,
    closedDays: limits.closedDaysMaxLength,
  };
  const prefix = "producer-shop-form";

  return (
    <form
      action={formAction}
      onSubmit={submitWithoutReset(formAction)}
      className="space-y-6"
      noValidate
    >
      {(Object.keys(SHOP_LABELS) as ShopField[]).map((field) => (
        <TextField
          key={field}
          id={`${prefix}-${field}`}
          name={field}
          label={SHOP_LABELS[field]}
          hint={SHOP_HINTS[field]}
          autoComplete="off"
          inputMode={
            field === "facebook" || field === "website" ? "url" : undefined
          }
          maxLength={maxLengths[field]}
          optional
          value={values[field]}
          error={errors[field]}
          onChange={(value) =>
            setValues((current) => ({ ...current, [field]: value }))
          }
        />
      ))}
      <FormResult
        pending={pending}
        state={state}
        errors={errors}
        labels={SHOP_LABELS}
        idPrefix={prefix}
        savedMessage={values !== opened ? null : savedMessage}
      />
      <SubmitButton pending={pending} label="店の情報と SNS を保存する" />
    </form>
  );
}
