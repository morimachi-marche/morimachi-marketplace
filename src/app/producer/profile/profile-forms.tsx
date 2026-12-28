"use client";

import { useActionState, useState } from "react";

import { RadioGroup } from "@/components/choice";
import { submitWithoutReset } from "@/components/form-submit";
import { Field, fieldDescribedBy, INPUT_CLASS } from "@/components/field";
import { Notice } from "@/components/notice";
import { PREFECTURES } from "@/lib/japanese-address";
import type {
  LegalNoticeField,
  LegalNoticeInput,
  ShippingOriginInput,
  YamatoCreditContractInput,
} from "@/modules/producer";

import {
  saveLegalNoticeAction,
  saveShippingOriginAction,
  saveYamatoCreditContractAction,
} from "./actions";
import {
  FormResult,
  remainingErrors,
  SubmitButton,
  TextField,
} from "./form-parts";
import { initialProfileFormState, profileErrorMessage } from "./state";

// 生産者の情報の画面(SCR-039)のうち、特定商取引法に基づく表記(FR-012)、発送元の都道府県(FR-028)、
// ヤマト運輸との掛売り契約の有無(FR-286)のフォーム。別々に保存する。生産者のページのフォームは page-forms.tsx にある。
// 入力は、状態(useState)で持つ。誤りを返したときに、入れた値を消さないためである。
// 長さの上限は、サーバーのページから受け取る(モジュールは、サーバーだけが読み込むため)。
// 保存の結果(savedMessage)と誤りの帯は、保存したフォームのボタンのすぐ上に示す。誤りの帯には、直す欄の名前を並べ、
// 欄の下に直し方を示す。送ったあとに値を変えた欄は、赤い文字も、帯の欄の名前も、送り直す前に消す(議事録_2026_1222)。
// 保存の結果は、そのあとに値を変えたら消す。ボタンのすぐ上に残すと、変えた値も保存したように見えるためである。

export type ProfileFormLimits = {
  sellerNameMaxLength: number;
  representativeNameMaxLength: number;
  addressLineMaxLength: number;
  buildingMaxLength: number;
};

const SELLER_TYPE_OPTIONS = [
  { value: "individual", label: "個人" },
  { value: "corporation", label: "法人" },
] as const;

const CONTRACT_OPTIONS = [
  { value: "yes", label: "結んでいる" },
  { value: "no", label: "結んでいない" },
] as const;

// 欄の名前。画面の並びの順に書く(誤りの帯に、この順で並べる)。
const LEGAL_NOTICE_LABELS: Record<LegalNoticeField, string> = {
  sellerType: "個人か法人か",
  sellerName: "氏名(名称)",
  representativeName: "代表者または通信販売の業務の責任者の氏名",
  postalCode: "郵便番号",
  prefectureCode: "都道府県",
  addressLine: "市区町村と番地",
  building: "建物名、部屋番号など(なければ空のまま)",
  phone: "電話番号",
};

// prefilled は、入力欄の最初の値が、生産者が Stripe に登録した情報から作ったものかである(FR-282)。
// そのときは、まだ保存も公開もしていないことを示す。
export function LegalNoticeForm({
  initial,
  prefilled,
  limits,
  savedMessage,
}: {
  initial: LegalNoticeInput;
  prefilled: boolean;
  savedMessage: string | null;
  limits: ProfileFormLimits;
}) {
  const [state, formAction, pending] = useActionState(
    saveLegalNoticeAction,
    initialProfileFormState,
  );
  const [values, setValues] = useState<LegalNoticeInput>(
    state.status === "invalid" ? state.input : initial,
  );
  const [opened] = useState(values);
  const errors = remainingErrors(state, values);
  if (values.sellerType !== "corporation") {
    // 個人では、代表者の氏名の欄を出さないため、誤りも示さない。
    delete errors.representativeName;
  }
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
      {prefilled && (
        <Notice kind="info" role="note">
          Stripe
          の売上の受け取りの登録で入れた情報を、入力欄に入れてあります。まだ保存していません。公開してよい内容かを確かめ、違うところを直してから、保存してください。
        </Notice>
      )}
      <RadioGroup
        id={`${prefix}-sellerType`}
        name="sellerType"
        legend={LEGAL_NOTICE_LABELS.sellerType}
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
        label={LEGAL_NOTICE_LABELS.sellerName}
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
          label={LEGAL_NOTICE_LABELS.representativeName}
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
        label={LEGAL_NOTICE_LABELS.postalCode}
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
        label={LEGAL_NOTICE_LABELS.prefectureCode}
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
        label={LEGAL_NOTICE_LABELS.addressLine}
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
        label={LEGAL_NOTICE_LABELS.building}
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
        label={LEGAL_NOTICE_LABELS.phone}
        hint="ハイフンは、あってもなくてもかまいません。"
        autoComplete="tel-national"
        inputMode="tel"
        widthClass="tablet:max-w-field-phone"
        value={values.phone}
        error={errors.phone}
        onChange={(value) => update("phone", value)}
      />
      <FormResult
        pending={pending}
        state={state}
        errors={errors}
        labels={LEGAL_NOTICE_LABELS}
        idPrefix={prefix}
        savedMessage={values !== opened ? null : savedMessage}
      />
      <SubmitButton pending={pending} label="表記を保存する" />
    </form>
  );
}

export function ShippingOriginForm({
  initial,
  savedMessage,
}: {
  initial: ShippingOriginInput;
  savedMessage: string | null;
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
  const [opened] = useState(value);
  const errors = remainingErrors(state, { prefectureCode: value });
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
      <Field id={id} label="発送元の都道府県" required error={error}>
        <PrefectureSelect
          id={id}
          value={value}
          error={error}
          onChange={setValue}
        />
      </Field>
      <FormResult
        pending={pending}
        state={state}
        errors={errors}
        labels={{ prefectureCode: "発送元の都道府県" }}
        idPrefix="shipping-origin"
        savedMessage={value !== opened ? null : savedMessage}
      />
      <SubmitButton pending={pending} label="発送元を保存する" />
    </form>
  );
}

// initial.hasContract は、答えていない生産者では空で、どちらの選択肢も選ばれていない状態で示す。
export function YamatoCreditContractForm({
  initial,
  savedMessage,
}: {
  initial: YamatoCreditContractInput;
  savedMessage: string | null;
}) {
  const [state, formAction, pending] = useActionState(
    saveYamatoCreditContractAction,
    initialProfileFormState,
  );
  const [value, setValue] = useState(
    state.status === "invalid" ? state.input.hasContract : initial.hasContract,
  );
  const [opened] = useState(value);
  const errors = remainingErrors(state, { hasContract: value });

  return (
    <form
      action={formAction}
      onSubmit={submitWithoutReset(formAction)}
      className="space-y-6"
      noValidate
    >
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
      <FormResult
        pending={pending}
        state={state}
        errors={errors}
        labels={{ hasContract: "掛売り契約の有無" }}
        idPrefix="yamato-credit-contract"
        savedMessage={value !== opened ? null : savedMessage}
      />
      <SubmitButton pending={pending} label="掛売り契約の有無を保存する" />
    </form>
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
