"use client";

import { useActionState, useState } from "react";

import type {
  MemberAddressError,
  MemberAddressField,
  MemberAddressInput,
} from "@/modules/account";

import { saveAddress } from "./actions";
import { ADDRESSES_PATH, initialAddressFormState } from "./state";
import { buttonClass } from "@/components/button";
import { Checkbox } from "@/components/choice";
import { submitWithoutReset } from "@/components/form-submit";
import { Field, fieldDescribedBy, INPUT_CLASS } from "@/components/field";
import { errorCountTitle, Notice } from "@/components/notice";
import { ErrorFieldLinks, SubmitResult } from "@/components/submit-result";
import { BackLink } from "@/components/text-link";

// 送り先の住所の保存と更新のフォーム(SCR-030)。
// 入力は、状態(useState)で持つ。誤りを返したときに、入れた値を消さないためである。
// 入力欄の ID には、フォームごとの接頭辞(追加は address-new-、更新は address-<住所の id>-)を付ける。
// Next.js は、前に開いたページを見えない状態で残すため、追加と更新のページで ID が重なると、ラベルが見えないページの
// 入力欄を指すためである。
// 都道府県と長さの上限は、サーバーのページから受け取る(モジュールは、サーバーだけが読み込むため)。
// 「いつもの送り先にする」は、会員が選ぶ。最初の1つを保存するときだけ、はじめからチェックを入れておく(議事録_2026_1203)。
export type AddressFormLimits = {
  prefectures: readonly string[];
  recipientNameMaxLength: number;
  addressLineMaxLength: number;
  buildingMaxLength: number;
};

const FIELD_ORDER = [
  "recipientName",
  "postalCode",
  "prefectureCode",
  "addressLine",
  "building",
  "phone",
] as const satisfies readonly MemberAddressField[];

const FIELD_LABELS: Record<MemberAddressField, string> = {
  recipientName: "氏名",
  postalCode: "郵便番号",
  prefectureCode: "都道府県",
  addressLine: "市区町村と番地",
  building: "建物名、部屋番号など(なければ空のまま)",
  phone: "電話番号",
};

export function AddressForm({
  addressId,
  initial,
  submitLabel,
  limits,
}: {
  addressId: string | null;
  initial: MemberAddressInput;
  submitLabel: string;
  limits: AddressFormLimits;
}) {
  const [state, formAction, pending] = useActionState(
    saveAddress.bind(null, addressId),
    initialAddressFormState,
  );
  const returned = state.status === "idle" ? undefined : state.input;
  const [values, setValues] = useState<MemberAddressInput>(returned ?? initial);
  // 送ったあとに値を変えた欄は、赤い文字も、帯の項目の名前も、送り直す前に消す。
  const errors: Partial<Record<MemberAddressField, MemberAddressError>> =
    state.status === "invalid"
      ? Object.fromEntries(
          Object.entries(state.errors).filter(([field]) => {
            const key = field as MemberAddressField;
            return values[key] === state.input[key];
          }),
        )
      : {};
  const idPrefix = `address-${addressId ?? "new"}`;
  const errorFields = FIELD_ORDER.filter((field) => errors[field]);

  function update<K extends keyof MemberAddressInput>(
    key: K,
    value: MemberAddressInput[K],
  ) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  return (
    <form
      action={formAction}
      onSubmit={submitWithoutReset(formAction)}
      className="mt-6 space-y-6"
      noValidate
    >
      <TextField
        idPrefix={idPrefix}
        field="recipientName"
        label={FIELD_LABELS.recipientName}
        autoComplete="name"
        maxLength={limits.recipientNameMaxLength}
        values={values}
        errors={errors}
        onChange={update}
      />
      <TextField
        idPrefix={idPrefix}
        field="postalCode"
        label={FIELD_LABELS.postalCode}
        hint="7桁の数字。ハイフンは、あってもなくてもかまいません。"
        autoComplete="postal-code"
        inputMode="numeric"
        widthClass="tablet:max-w-field-postal"
        values={values}
        errors={errors}
        onChange={update}
      />

      <Field
        id={`${idPrefix}-prefectureCode`}
        label={FIELD_LABELS.prefectureCode}
        required
        error={
          errors.prefectureCode
            ? errorMessage(errors.prefectureCode)
            : undefined
        }
      >
        <select
          id={`${idPrefix}-prefectureCode`}
          name="prefectureCode"
          autoComplete="address-level1"
          required
          value={values.prefectureCode}
          onChange={(event) => update("prefectureCode", event.target.value)}
          aria-invalid={errors.prefectureCode !== undefined}
          aria-describedby={fieldDescribedBy(`${idPrefix}-prefectureCode`, {
            error: errors.prefectureCode,
          })}
          className={`${INPUT_CLASS} tablet:max-w-field-prefecture`}
        >
          <option value="">選んでください</option>
          {limits.prefectures.map((name, index) => (
            <option key={name} value={String(index + 1)}>
              {name}
            </option>
          ))}
        </select>
      </Field>

      <TextField
        idPrefix={idPrefix}
        field="addressLine"
        label={FIELD_LABELS.addressLine}
        autoComplete="address-line1"
        maxLength={limits.addressLineMaxLength}
        values={values}
        errors={errors}
        onChange={update}
      />
      <TextField
        idPrefix={idPrefix}
        field="building"
        label={FIELD_LABELS.building}
        autoComplete="address-line2"
        maxLength={limits.buildingMaxLength}
        optional
        values={values}
        errors={errors}
        onChange={update}
      />
      <TextField
        idPrefix={idPrefix}
        field="phone"
        label={FIELD_LABELS.phone}
        hint="ハイフンは、あってもなくてもかまいません。"
        autoComplete="tel-national"
        inputMode="tel"
        widthClass="tablet:max-w-field-phone"
        values={values}
        errors={errors}
        onChange={update}
      />

      <Checkbox
        id={`${idPrefix}-makeDefault`}
        name="makeDefault"
        checked={values.makeDefault}
        onChange={(event) => update("makeDefault", event.target.checked)}
        label="いつものお届け先にする"
      />

      <SubmitResult pending={pending}>
        {errorFields.length > 0 && (
          <Notice
            kind="error"
            title={errorCountTitle(errorFields.length, {
              allMissing: errorFields.every(
                (field) => errors[field] === "required",
              ),
            })}
          >
            <ErrorFieldLinks
              fields={errorFields.map((field) => ({
                id: `${idPrefix}-${field}`,
                label: FIELD_LABELS[field],
              }))}
            />
          </Notice>
        )}
        {state.status === "limit_reached" && (
          <Notice kind="error">
            保存できるのは20件までです。使わないお届け先を消してから、保存してください。
          </Notice>
        )}
        {state.status === "not_found" && (
          <Notice kind="error">
            このお届け先は見つかりません。ほかの画面で消された可能性があります。
          </Notice>
        )}
      </SubmitResult>
      <button
        type="submit"
        disabled={pending}
        className={buttonClass({ fullWidth: true })}
      >
        {pending ? "保存しています" : submitLabel}
      </button>
      <p>
        <BackLink href={ADDRESSES_PATH}>お届け先の一覧に戻る</BackLink>
      </p>
    </form>
  );
}

type TextFieldKey = Exclude<MemberAddressField, "prefectureCode">;

function TextField({
  idPrefix,
  field,
  label,
  hint,
  autoComplete,
  inputMode,
  maxLength,
  optional = false,
  widthClass,
  values,
  errors,
  onChange,
}: {
  idPrefix: string;
  field: TextFieldKey;
  label: string;
  hint?: string;
  autoComplete: string;
  inputMode?: "numeric" | "tel";
  maxLength?: number;
  optional?: boolean;
  // 短い値の欄を、中身の長さに合わせて狭くするクラス(globals.css の「フォームの幅」)
  widthClass?: string;
  values: MemberAddressInput;
  errors: Partial<Record<MemberAddressField, MemberAddressError>>;
  onChange: (key: TextFieldKey, value: string) => void;
}) {
  const id = `${idPrefix}-${field}`;
  const error = errors[field];
  const errorText = error ? errorMessage(error) : undefined;
  return (
    <Field
      id={id}
      label={label}
      required={!optional}
      hint={hint}
      error={errorText}
    >
      <input
        id={id}
        name={field}
        type="text"
        autoComplete={autoComplete}
        inputMode={inputMode}
        maxLength={maxLength}
        required={!optional}
        value={values[field]}
        onChange={(event) => onChange(field, event.target.value)}
        aria-invalid={error !== undefined}
        aria-describedby={fieldDescribedBy(id, { hint, error: errorText })}
        className={`${INPUT_CLASS} ${widthClass ?? ""}`}
      />
    </Field>
  );
}

function errorMessage(error: MemberAddressError): string {
  switch (error) {
    case "required":
      return "入力してください。";
    case "too_long":
      return "長すぎます。短くしてください。";
    case "postal_code_invalid":
      return "郵便番号は、7桁の数字で入れてください。";
    case "prefecture_invalid":
      return "都道府県を選んでください。";
    case "phone_invalid":
      return "電話番号は、0で始まる10桁か11桁の数字で入れてください。";
  }
}
