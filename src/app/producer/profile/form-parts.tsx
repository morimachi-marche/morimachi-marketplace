"use client";

import { buttonClass } from "@/components/button";
import { Field, fieldDescribedBy, INPUT_CLASS } from "@/components/field";
import { errorCountTitle, Notice } from "@/components/notice";
import { ErrorFieldLinks, SubmitResult } from "@/components/submit-result";
import { normalizeNewlines } from "@/lib/newlines";

import {
  profileErrorMessage,
  type ProfileFormError,
  type ProfileFormState,
} from "./state";

// 生産者の情報の画面(SCR-039)のフォームで、共通に使う部品。

// 誤りを返したが、項目ごとの誤りがないとき(データベースの決まりで断られたとき)の文。
const FORM_ERROR = "保存できませんでした。入力を確かめてください。";

export function TextField({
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
  inputMode?: "numeric" | "tel" | "url";
  maxLength?: number;
  optional?: boolean;
  // 短い値の欄を、中身の長さに合わせて狭くするクラス(globals.css の「フォームの幅」)
  widthClass?: string;
  value: string;
  error: ProfileFormError | undefined;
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

// 送ったあとに値を変えていない欄の誤り。送った値の改行は、ブラウザーが CRLF に変えているため、そろえてから比べる。
export function remainingErrors<Field extends string>(
  state: ProfileFormState<Field, Record<Field, string>>,
  values: Record<Field, string>,
): Partial<Record<Field, ProfileFormError>> {
  const remaining: Partial<Record<Field, ProfileFormError>> = {};
  if (state.status === "invalid") {
    for (const field of Object.keys(state.errors) as Field[]) {
      if (
        normalizeNewlines(state.input[field]) ===
        normalizeNewlines(values[field])
      ) {
        remaining[field] = state.errors[field];
      }
    }
  }
  return remaining;
}

// 送信のボタンのすぐ上に示す結果。誤りがあるときは、直す欄の数と名前を示し、直す欄がなくなったら消す。
// 欄ごとの誤りがないのに断られたとき(データベースの決まりで断られたとき)は、確かめるよう示す。
export function FormResult<Field extends string>({
  pending,
  state,
  errors,
  labels,
  idPrefix,
  savedMessage,
}: {
  pending: boolean;
  state: ProfileFormState<Field, Record<Field, string>>;
  errors: Partial<Record<Field, ProfileFormError>>;
  labels: Record<Field, string>;
  idPrefix: string;
  savedMessage: string | null;
}) {
  const fields = (Object.keys(labels) as Field[]).filter(
    (field) => errors[field],
  );
  return (
    <SubmitResult pending={pending}>
      {state.status === "idle" ? (
        savedMessage ? (
          <Notice kind="info">{savedMessage}</Notice>
        ) : null
      ) : fields.length > 0 ? (
        <Notice
          kind="error"
          title={errorCountTitle(fields.length, {
            allMissing: fields.every(
              (field) =>
                errors[field] === "required" ||
                errors[field] === "choice_required",
            ),
          })}
        >
          <ErrorFieldLinks
            fields={fields.map((field) => ({
              id: `${idPrefix}-${field}`,
              label: labels[field],
            }))}
          />
        </Notice>
      ) : Object.keys(state.errors).length === 0 ? (
        <Notice kind="error">{FORM_ERROR}</Notice>
      ) : null}
    </SubmitResult>
  );
}

// disabled は、画像を送っている間など、まだ保存できないときに渡す。
export function SubmitButton({
  pending,
  disabled = false,
  label,
}: {
  pending: boolean;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className={buttonClass({ fullWidth: true })}
    >
      {pending ? "保存しています" : label}
    </button>
  );
}
