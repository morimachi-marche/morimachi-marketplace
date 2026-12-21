"use client";

import { useActionState, useState } from "react";

import { buttonClass } from "@/components/button";
import { RadioGroup } from "@/components/choice";
import { submitWithoutReset } from "@/components/form-submit";
import { Field, fieldDescribedBy, INPUT_CLASS } from "@/components/field";
import { errorCountTitle, Notice } from "@/components/notice";
import { Textarea } from "@/components/textarea";
import { PREFECTURES } from "@/lib/japanese-address";
import { characterLength } from "@/lib/text-length";
import type {
  LegalNoticeField,
  LegalNoticeInput,
  PageField,
  PageInput,
  ProfileInputError,
  ShippingOriginInput,
  YamatoCreditContractInput,
} from "@/modules/producer";

import {
  saveLegalNoticeAction,
  savePageAction,
  saveShippingOriginAction,
  saveYamatoCreditContractAction,
} from "./actions";
import { initialProfileFormState, profileErrorMessage } from "./state";

// 生産者の情報の画面(SCR-039)の4つのフォーム。特定商取引法に基づく表記(FR-012)、生産者のページの情報(FR-014)、
// 発送元の都道府県(FR-028)、ヤマト運輸との掛売り契約の有無(FR-286)を、別々に保存する。
// 入力は、状態(useState)で持つ。誤りを返したときに、入れた値を消さないためである。
// 長さの上限は、サーバーのページから受け取る(モジュールは、サーバーだけが読み込むため)。
// 誤りを返したときは、フォームの上に、直す項目の数を誤りの帯で示し、欄の下に直し方を示す(議事録_2026_1219)。

export type ProfileFormLimits = {
  sellerNameMaxLength: number;
  representativeNameMaxLength: number;
  addressLineMaxLength: number;
  buildingMaxLength: number;
  displayNameMaxLength: number;
  introductionMaxLength: number;
};

// 誤りを返したが、項目ごとの誤りがないとき(データベースの決まりで断られたとき)の文。
const FORM_ERROR = "保存できませんでした。入力を確かめてください。";

const SELLER_TYPE_OPTIONS = [
  { value: "individual", label: "個人" },
  { value: "corporation", label: "法人" },
] as const;

const CONTRACT_OPTIONS = [
  { value: "yes", label: "結んでいる" },
  { value: "no", label: "結んでいない" },
] as const;

// prefilled は、入力欄の最初の値が、生産者が Stripe に登録した情報から作ったものかである(FR-282)。
// そのときは、まだ保存も公開もしていないことを示す。
export function LegalNoticeForm({
  initial,
  prefilled,
  limits,
}: {
  initial: LegalNoticeInput;
  prefilled: boolean;
  limits: ProfileFormLimits;
}) {
  const [state, formAction, pending] = useActionState(
    saveLegalNoticeAction,
    initialProfileFormState,
  );
  const [values, setValues] = useState<LegalNoticeInput>(
    state.status === "invalid" ? state.input : initial,
  );
  const errors = state.status === "invalid" ? state.errors : {};
  const update = (key: LegalNoticeField, value: string) =>
    setValues((current) => ({ ...current, [key]: value }));
  const prefix = "legal-notice";
  const prefectureError = errors.prefectureCode
    ? profileErrorMessage(errors.prefectureCode)
    : undefined;

  return (
    <form
      action={formAction}
      onSubmit={submitWithoutReset(formAction)}
      className="space-y-6"
      noValidate
    >
      <FormErrors invalid={state.status === "invalid"} errors={errors} />
      {prefilled && (
        <Notice kind="info" role="note">
          Stripe
          の受け取りの登録で入れた情報を、入力欄に入れてあります。まだ保存していません。公開してよい内容かを確かめ、違うところを直してから、保存してください。
        </Notice>
      )}
      <RadioGroup
        id={`${prefix}-sellerType`}
        name="sellerType"
        legend="個人か法人か"
        options={SELLER_TYPE_OPTIONS}
        value={values.sellerType}
        onChange={(value) => update("sellerType", value)}
        required
        // 選ぶ項目のため、空のときも「入力してください」ではなく、選ぶように示す
        error={
          errors.sellerType
            ? profileErrorMessage("seller_type_invalid")
            : undefined
        }
      />
      <TextField
        id={`${prefix}-sellerName`}
        name="sellerName"
        label="氏名(名称)"
        hint="省略せずに入れてください。屋号やサイトの名前だけでは足りません。"
        autoComplete="organization"
        maxLength={limits.sellerNameMaxLength}
        value={values.sellerName}
        error={errors.sellerName}
        onChange={(value) => update("sellerName", value)}
      />
      {values.sellerType === "corporation" && (
        <TextField
          id={`${prefix}-representativeName`}
          name="representativeName"
          label="代表者または通信販売の業務の責任者の氏名"
          autoComplete="name"
          maxLength={limits.representativeNameMaxLength}
          value={values.representativeName}
          error={errors.representativeName}
          onChange={(value) => update("representativeName", value)}
        />
      )}
      <TextField
        id={`${prefix}-postalCode`}
        name="postalCode"
        label="郵便番号"
        hint="7桁の数字。ハイフンは、あってもなくてもかまいません。"
        autoComplete="postal-code"
        inputMode="numeric"
        widthClass="tablet:max-w-field-postal"
        value={values.postalCode}
        error={errors.postalCode}
        onChange={(value) => update("postalCode", value)}
      />
      <Field
        id={`${prefix}-prefectureCode`}
        label="都道府県"
        required
        error={prefectureError}
      >
        <PrefectureSelect
          id={`${prefix}-prefectureCode`}
          autoComplete="address-level1"
          value={values.prefectureCode}
          error={prefectureError}
          onChange={(value) => update("prefectureCode", value)}
        />
      </Field>
      <TextField
        id={`${prefix}-addressLine`}
        name="addressLine"
        label="市区町村と番地"
        hint="番地まで省略せずに入れてください。"
        autoComplete="address-line1"
        maxLength={limits.addressLineMaxLength}
        value={values.addressLine}
        error={errors.addressLine}
        onChange={(value) => update("addressLine", value)}
      />
      <TextField
        id={`${prefix}-building`}
        name="building"
        label="建物名、部屋番号など(なければ空のまま)"
        autoComplete="address-line2"
        maxLength={limits.buildingMaxLength}
        optional
        value={values.building}
        error={errors.building}
        onChange={(value) => update("building", value)}
      />
      <TextField
        id={`${prefix}-phone`}
        name="phone"
        label="電話番号"
        hint="ハイフンは、あってもなくてもかまいません。"
        autoComplete="tel-national"
        inputMode="tel"
        widthClass="tablet:max-w-field-phone"
        value={values.phone}
        error={errors.phone}
        onChange={(value) => update("phone", value)}
      />
      <SubmitButton pending={pending} label="表記を保存する" />
    </form>
  );
}

export function PageForm({
  initial,
  limits,
}: {
  initial: PageInput;
  limits: ProfileFormLimits;
}) {
  const [state, formAction, pending] = useActionState(
    savePageAction,
    initialProfileFormState,
  );
  const [values, setValues] = useState<PageInput>(
    state.status === "invalid" ? state.input : initial,
  );
  const errors: Partial<Record<PageField, ProfileInputError>> =
    state.status === "invalid" ? state.errors : {};
  const prefix = "producer-page";

  return (
    <form action={formAction} className="space-y-6" noValidate>
      <FormErrors invalid={state.status === "invalid"} errors={errors} />
      <TextField
        id={`${prefix}-displayName`}
        name="displayName"
        label="表示名(なければ空のまま)"
        autoComplete="off"
        maxLength={limits.displayNameMaxLength}
        optional
        value={values.displayName}
        error={errors.displayName}
        onChange={(value) =>
          setValues((current) => ({ ...current, displayName: value }))
        }
      />
      <Field
        id={`${prefix}-introduction`}
        label="紹介文(なければ空のまま)"
        count={{
          length: characterLength(values.introduction),
          max: limits.introductionMaxLength,
        }}
        error={
          errors.introduction
            ? profileErrorMessage(errors.introduction)
            : undefined
        }
      >
        <Textarea
          id={`${prefix}-introduction`}
          name="introduction"
          rows={6}
          maxLength={limits.introductionMaxLength}
          value={values.introduction}
          onChange={(event) =>
            setValues((current) => ({
              ...current,
              introduction: event.target.value,
            }))
          }
          aria-invalid={errors.introduction !== undefined}
          aria-describedby={fieldDescribedBy(`${prefix}-introduction`, {
            count: true,
            error: errors.introduction,
          })}
        />
      </Field>
      <SubmitButton pending={pending} label="森びとのページの情報を保存する" />
    </form>
  );
}

export function ShippingOriginForm({
  initial,
}: {
  initial: ShippingOriginInput;
}) {
  const [state, formAction, pending] = useActionState(
    saveShippingOriginAction,
    initialProfileFormState,
  );
  const [value, setValue] = useState(
    state.status === "invalid"
      ? state.input.prefectureCode
      : initial.prefectureCode,
  );
  const errors = state.status === "invalid" ? state.errors : {};
  const error = errors.prefectureCode
    ? profileErrorMessage(errors.prefectureCode)
    : undefined;
  const id = "shipping-origin-prefectureCode";

  return (
    <form
      action={formAction}
      onSubmit={submitWithoutReset(formAction)}
      className="space-y-6"
      noValidate
    >
      <FormErrors invalid={state.status === "invalid"} errors={errors} />
      <Field id={id} label="発送元の都道府県" required error={error}>
        <PrefectureSelect
          id={id}
          value={value}
          error={error}
          onChange={setValue}
        />
      </Field>
      <SubmitButton pending={pending} label="発送元を保存する" />
    </form>
  );
}

// initial.hasContract は、答えていない生産者では空で、どちらの選択肢も選ばれていない状態で示す。
export function YamatoCreditContractForm({
  initial,
}: {
  initial: YamatoCreditContractInput;
}) {
  const [state, formAction, pending] = useActionState(
    saveYamatoCreditContractAction,
    initialProfileFormState,
  );
  const [value, setValue] = useState(
    state.status === "invalid" ? state.input.hasContract : initial.hasContract,
  );
  const errors = state.status === "invalid" ? state.errors : {};

  return (
    <form
      action={formAction}
      onSubmit={submitWithoutReset(formAction)}
      className="space-y-6"
      noValidate
    >
      <FormErrors invalid={state.status === "invalid"} errors={errors} />
      <RadioGroup
        id="yamato-credit-contract-hasContract"
        name="hasContract"
        legend="ヤマト運輸と掛売り契約を結んでいますか"
        options={CONTRACT_OPTIONS}
        value={value}
        onChange={setValue}
        required
        error={
          errors.hasContract
            ? profileErrorMessage(errors.hasContract)
            : undefined
        }
      />
      <SubmitButton pending={pending} label="掛売り契約の有無を保存する" />
    </form>
  );
}

function TextField({
  id,
  name,
  label,
  hint,
  autoComplete,
  inputMode,
  maxLength,
  optional = false,
  widthClass,
  value,
  error,
  onChange,
}: {
  id: string;
  name: string;
  label: string;
  hint?: string;
  autoComplete: string;
  inputMode?: "numeric" | "tel";
  maxLength?: number;
  optional?: boolean;
  // 短い値の欄を、中身の長さに合わせて狭くするクラス(globals.css の「フォームの幅」)
  widthClass?: string;
  value: string;
  error: ProfileInputError | undefined;
  onChange: (value: string) => void;
}) {
  const errorText = error ? profileErrorMessage(error) : undefined;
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
        name={name}
        type="text"
        autoComplete={autoComplete}
        inputMode={inputMode}
        maxLength={maxLength}
        required={!optional}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error !== undefined}
        aria-describedby={fieldDescribedBy(id, { hint, error: errorText })}
        className={`${INPUT_CLASS} ${widthClass ?? ""}`}
      />
    </Field>
  );
}

function PrefectureSelect({
  id,
  autoComplete,
  value,
  error,
  onChange,
}: {
  id: string;
  autoComplete?: string;
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
}) {
  return (
    <select
      id={id}
      name="prefectureCode"
      autoComplete={autoComplete}
      required
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-invalid={error !== undefined}
      aria-describedby={fieldDescribedBy(id, { error })}
      className={`${INPUT_CLASS} tablet:max-w-field-prefecture`}
    >
      <option value="">選んでください</option>
      {PREFECTURES.map((name, index) => (
        <option key={name} value={String(index + 1)}>
          {name}
        </option>
      ))}
    </select>
  );
}

// フォームの上の誤りの帯。項目ごとの誤りがあるときは、直す項目の数を示す。
// 項目ごとの誤りがないのに断られたとき(データベースの決まりで断られたとき)は、確かめるよう示す。
function FormErrors({
  invalid,
  errors,
}: {
  invalid: boolean;
  errors: Partial<Record<string, ProfileInputError>>;
}) {
  if (!invalid) return null;
  const kinds = Object.values(errors);
  if (kinds.length === 0) {
    return <Notice kind="error">{FORM_ERROR}</Notice>;
  }
  return (
    <Notice
      kind="error"
      title={errorCountTitle(kinds.length, {
        allMissing: kinds.every(
          (error) => error === "required" || error === "choice_required",
        ),
      })}
    />
  );
}

function SubmitButton({ pending, label }: { pending: boolean; label: string }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className={buttonClass({ fullWidth: true })}
    >
      {pending ? "保存しています" : label}
    </button>
  );
}
