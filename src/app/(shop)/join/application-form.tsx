"use client";

import { useActionState, useState } from "react";

import { buttonClass } from "@/components/button";
import { Field, fieldDescribedBy, TextInput } from "@/components/field";
import { submitWithoutReset } from "@/components/form-submit";
import { errorCountTitle, Notice } from "@/components/notice";
import { ErrorFieldLinks, SubmitResult } from "@/components/submit-result";
import { TextLink } from "@/components/text-link";
import { Textarea } from "@/components/textarea";
import { normalizeNewlines } from "@/lib/newlines";
import { characterLength } from "@/lib/text-length";

import {
  initialShopApplicationFormState,
  SHOP_APPLICATION_EMAIL_MAX_LENGTH,
  SHOP_APPLICATION_ITEMS_MAX_LENGTH,
  SHOP_APPLICATION_NAME_MAX_LENGTH,
  type ShopApplicationFormState,
} from "./state";

type FieldKey = "applicantName" | "shopName" | "email" | "items";

const LABELS: Record<FieldKey, string> = {
  applicantName: "お名前",
  shopName: "お店の名前、またはお仕事の内容",
  email: "メールアドレス",
  items: "商品やサービス",
};

const MAX_LENGTHS: Record<FieldKey, number> = {
  applicantName: SHOP_APPLICATION_NAME_MAX_LENGTH,
  shopName: SHOP_APPLICATION_NAME_MAX_LENGTH,
  email: SHOP_APPLICATION_EMAIL_MAX_LENGTH,
  items: SHOP_APPLICATION_ITEMS_MAX_LENGTH,
};

const KEYS = Object.keys(LABELS) as FieldKey[];

const fieldId = (key: FieldKey) => `shop-application-${key}`;

// 出店の申し込みのフォーム(SCR-076。Issue #434)。4つの欄は、すべて必須である。
// 誤りを返したときは、入れた値を残し、直した欄は、送り直す前に、赤い文字を消す。
// 送ったあとは、フォームの場所に、受け付けたことを示す。送った人に、メールは送らない。
export function ShopApplicationForm({
  action,
}: {
  action: (
    state: ShopApplicationFormState,
    formData: FormData,
  ) => Promise<ShopApplicationFormState>;
}) {
  const [state, formAction, pending] = useActionState(
    action,
    initialShopApplicationFormState,
  );
  const [values, setValues] = useState<Record<FieldKey, string>>({
    applicantName: "",
    shopName: "",
    email: "",
    items: "",
  });
  const [edited, setEdited] = useState<ReadonlySet<FieldKey>>(new Set());

  if (state.status === "accepted") {
    return (
      <Notice
        kind="info"
        title="お申し込みを受け付けました。"
        className="mt-6 scroll-mt-4"
      >
        出店をお願いする方には、招待のメールをお送りします。
      </Notice>
    );
  }

  const length = (key: FieldKey) =>
    characterLength(normalizeNewlines(values[key]).trim());

  function errorOf(key: FieldKey): string | undefined {
    if (state.status !== "invalid" || edited.has(key)) {
      return undefined;
    }
    if (length(key) === 0) {
      return `${LABELS[key]}を入力してください。`;
    }
    if (length(key) > MAX_LENGTHS[key]) {
      return `${MAX_LENGTHS[key]}文字までで入力してください。`;
    }
    if (key === "email" && !/^[^\s@]+@[^\s@]+$/.test(values.email.trim())) {
      return "メールアドレスの形が正しくありません。";
    }
    return undefined;
  }

  const errors = Object.fromEntries(
    KEYS.map((key) => [key, errorOf(key)]),
  ) as Record<FieldKey, string | undefined>;
  const errorKeys = KEYS.filter((key) => errors[key]);

  function inputProps(key: FieldKey, hint?: string, count?: boolean) {
    return {
      id: fieldId(key),
      name: key,
      required: true,
      value: values[key],
      "aria-invalid": errors[key] !== undefined,
      "aria-describedby": fieldDescribedBy(fieldId(key), {
        hint,
        count,
        error: errors[key],
      }),
      onChange: (event: { target: { value: string } }) => {
        const { value } = event.target;
        setValues((previous) => ({ ...previous, [key]: value }));
        setEdited((previous) => new Set(previous).add(key));
      },
    };
  }

  // 生産者など、お店の名前がない人も申し込めるようにする。
  const shopNameHint =
    "お店の名前がない方は、「農作物の販売」のように書いてください。";
  const emailHint = "招待のメールを、このメールアドレスにお送りします。";
  const itemsHint = "例: コーヒー豆、季節の野菜、お弁当、宿泊";

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        setEdited(new Set());
        submitWithoutReset(formAction)(event);
      }}
      className="mt-6 space-y-6"
      noValidate
    >
      <Field
        id={fieldId("applicantName")}
        label={LABELS.applicantName}
        required
        error={errors.applicantName}
      >
        <TextInput {...inputProps("applicantName")} autoComplete="name" />
      </Field>
      <Field
        id={fieldId("shopName")}
        label={LABELS.shopName}
        required
        hint={shopNameHint}
        error={errors.shopName}
      >
        <TextInput
          {...inputProps("shopName", shopNameHint)}
          autoComplete="organization"
        />
      </Field>
      <Field
        id={fieldId("email")}
        label={LABELS.email}
        required
        hint={emailHint}
        error={errors.email}
      >
        <TextInput
          {...inputProps("email", emailHint)}
          type="email"
          inputMode="email"
          autoComplete="email"
        />
      </Field>
      <Field
        id={fieldId("items")}
        label={LABELS.items}
        required
        hint={itemsHint}
        count={{ length: length("items"), max: MAX_LENGTHS.items }}
        error={errors.items}
      >
        <Textarea {...inputProps("items", itemsHint, true)} rows={4} />
      </Field>
      <p className="text-note text-text-muted">
        入力した内容は、出店のご案内のためだけに使います。くわしくは、
        <TextLink href="/privacy" target="_blank">
          プライバシーポリシー
        </TextLink>
        をご確認ください。
      </p>
      <SubmitResult pending={pending}>
        {state.status === "rejected" ? (
          <Notice kind="error">
            送信できませんでした。時間をおいて、もう一度お試しください。
          </Notice>
        ) : state.status === "closed" ? (
          <Notice kind="error">
            ただいま、お申し込みを受け付けられません。時間をおいて、もう一度お試しください。
          </Notice>
        ) : errorKeys.length > 0 ? (
          <Notice
            kind="error"
            title={errorCountTitle(errorKeys.length, {
              allMissing: errorKeys.every((key) => length(key) === 0),
            })}
          >
            <ErrorFieldLinks
              fields={errorKeys.map((key) => ({
                id: fieldId(key),
                label: LABELS[key],
              }))}
            />
          </Notice>
        ) : null}
      </SubmitResult>
      <button
        type="submit"
        disabled={pending}
        className={buttonClass({ fullWidth: true })}
      >
        {pending ? "送信しています" : "出店を申し込む"}
      </button>
    </form>
  );
}
