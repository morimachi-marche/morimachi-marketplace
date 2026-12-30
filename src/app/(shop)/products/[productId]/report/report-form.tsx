"use client";

import { useActionState, useState } from "react";

import { buttonClass } from "@/components/button";
import { RadioGroup, type RadioOption } from "@/components/choice";
import { Field, fieldDescribedBy } from "@/components/field";
import { submitWithoutReset } from "@/components/form-submit";
import { errorCountTitle, Notice } from "@/components/notice";
import { SubmitResult } from "@/components/submit-result";
import { Textarea } from "@/components/textarea";
import { normalizeNewlines } from "@/lib/newlines";
import { characterLength } from "@/lib/text-length";

import { submitProductReport } from "./actions";
import {
  initialProductReportFormState,
  PRODUCT_REPORT_FORM_MESSAGES,
  PRODUCT_REPORT_REFUSAL_MESSAGES,
} from "./state";

// 商品を報告するフォーム。種類と内容は、どちらも必須である。
// 誤りを返したときは、入れた値を残す。送信の間は押せなくし、続けて2回送られないようにする。
// 2回送られても、2回目は断られ、記録と通知は増えない(データベースの関数)。
export function ReportForm({
  productId,
  kinds,
  maxLength,
}: {
  productId: string;
  kinds: readonly RadioOption[];
  maxLength: number;
}) {
  const [state, formAction, pending] = useActionState(
    submitProductReport,
    initialProductReportFormState,
  );
  const [kind, setKind] = useState<string>();
  const [body, setBody] = useState("");
  // 送ったあとに直した欄は、赤い文字を消す(送り直す前に、まだ誤りがあるように見せないため)。
  const [edited, setEdited] = useState({ kind: false, body: false });
  const length = characterLength(normalizeNewlines(body).trim());
  const invalid = state.status === "invalid";
  const kindError =
    invalid && !edited.kind && !kind
      ? PRODUCT_REPORT_FORM_MESSAGES.kind_required
      : undefined;
  const bodyError =
    invalid && !edited.body
      ? length === 0
        ? PRODUCT_REPORT_FORM_MESSAGES.body_required
        : length > maxLength
          ? PRODUCT_REPORT_FORM_MESSAGES.body_too_long
          : undefined
      : undefined;
  const errorCount = (kindError ? 1 : 0) + (bodyError ? 1 : 0);
  const bodyId = "product-report-body";

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        setEdited({ kind: false, body: false });
        submitWithoutReset(formAction)(event);
      }}
      className="mt-6 space-y-6"
      noValidate
    >
      <input type="hidden" name="productId" value={productId} />
      <RadioGroup
        id="product-report-kind"
        name="kind"
        legend="報告の種類"
        options={kinds}
        value={kind}
        onChange={(value) => {
          setKind(value);
          setEdited((previous) => ({ ...previous, kind: true }));
        }}
        required
        error={kindError}
      />
      <Field
        id={bodyId}
        label="内容"
        required
        hint="どこが、どう違うかを書いてください。"
        count={{ length, max: maxLength }}
        error={bodyError}
      >
        <Textarea
          id={bodyId}
          name="body"
          rows={5}
          required
          value={body}
          onChange={(event) => {
            setBody(event.target.value);
            setEdited((previous) => ({ ...previous, body: true }));
          }}
          aria-invalid={bodyError !== undefined}
          aria-describedby={fieldDescribedBy(bodyId, {
            hint: true,
            count: true,
            error: bodyError,
          })}
        />
      </Field>
      <SubmitResult pending={pending}>
        {state.status === "rejected" ? (
          <Notice kind="error">
            送信を受け付けられませんでした。時間をおいて、もう一度お試しください。
          </Notice>
        ) : state.status === "refused" ? (
          <Notice kind="error">
            {PRODUCT_REPORT_REFUSAL_MESSAGES[state.reason]}
          </Notice>
        ) : errorCount > 0 ? (
          <Notice
            kind="error"
            title={errorCountTitle(errorCount, {
              allMissing: length <= maxLength,
            })}
          />
        ) : null}
      </SubmitResult>
      <button
        type="submit"
        disabled={pending}
        className={buttonClass({ fullWidth: true })}
      >
        {pending ? "送信しています" : "報告を送る"}
      </button>
    </form>
  );
}
