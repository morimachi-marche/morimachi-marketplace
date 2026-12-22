import type { InputHTMLAttributes, ReactNode } from "react";

import { FieldError, RequiredBadge } from "./field";

// チェックボックスとラジオボタン(globals.css の「部品の決まり」)。
// - チェックボックス: いくつでも選ぶ、同意する。オンとオフのスイッチは使わない(状態が分かりにくいため)。
// - ラジオボタン: 1つだけ選ぶ。選択肢が4つまでのときに使い、すべての選択肢を画面に並べる。5つ以上は Select にする。
// 文が2行になっても、印は文の1行目にそろえる。行のどこを押しても選べ、押す場所は 44px 以上にする。

const MARK_CLASS = "mt-1 size-5 shrink-0 accent-brand";

export function Checkbox({
  label,
  error = false,
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  label: ReactNode;
  error?: boolean;
}) {
  return (
    <label
      className={`flex min-h-11 cursor-pointer items-start gap-3 py-2 ${className ?? ""}`}
    >
      <input
        {...props}
        type="checkbox"
        aria-invalid={error || undefined}
        className={MARK_CLASS}
      />
      <span className="min-w-0">{label}</span>
    </label>
  );
}

export type RadioOption = {
  value: string;
  label: ReactNode;
  description?: ReactNode;
};

// 選択肢を枠で囲み、枠のどこを押しても選べるようにする。
// 名前、補足、誤りの文は、Field と同じ形で、fieldset の中に置く。
export function RadioGroup({
  id,
  name,
  legend,
  options,
  value,
  onChange,
  required = false,
  hint,
  error,
  disabled = false,
}: {
  id: string;
  name: string;
  legend: ReactNode;
  options: readonly RadioOption[];
  value: string | undefined;
  onChange: (value: string) => void;
  required?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  disabled?: boolean;
}) {
  const describedBy =
    [hint ? `${id}-hint` : "", error ? `${id}-error` : ""]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <fieldset
      id={id}
      aria-labelledby={`${id}-legend`}
      aria-describedby={describedBy}
      aria-invalid={error ? true : undefined}
      className="flex flex-col gap-1.5"
    >
      {/* まとまりの名前は、legend の文字だけにする(aria-labelledby)。「必須」の札が名前に混ざらないようにするため。
          legend は fieldset の最初に置く決まりがあるため、札は Field と違い legend の中に残す。 */}
      <legend className="mb-1.5 flex items-center gap-2 text-card font-bold">
        <span id={`${id}-legend`}>{legend}</span>
        {required ? <RequiredBadge /> : null}
      </legend>
      {hint ? (
        <p id={`${id}-hint`} className="text-note text-text-muted">
          {hint}
        </p>
      ) : null}
      <div className="flex flex-col gap-2">
        {options.map((option) => {
          const checked = option.value === value;
          return (
            <label
              key={option.value}
              className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-input border px-4 py-3 ${
                checked
                  ? "border-2 border-brand bg-brand-surface"
                  : error
                    ? "border-2 border-error bg-white"
                    : "border-border-strong bg-white"
              } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={checked}
                required={required}
                disabled={disabled}
                onChange={() => onChange(option.value)}
                className={MARK_CLASS}
              />
              <span className="min-w-0">
                <span className="block">{option.label}</span>
                {option.description ? (
                  <span className="block text-note text-text-muted">
                    {option.description}
                  </span>
                ) : null}
              </span>
            </label>
          );
        })}
      </div>
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </fieldset>
  );
}
