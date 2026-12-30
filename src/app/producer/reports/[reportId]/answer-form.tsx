"use client";

import { useActionState, useState } from "react";

import { buttonClass } from "@/components/button";
import { RadioGroup, type RadioOption } from "@/components/choice";
import { Field, fieldDescribedBy } from "@/components/field";
import { submitWithoutReset } from "@/components/form-submit";
import { Textarea } from "@/components/textarea";
import { normalizeNewlines } from "@/lib/newlines";
import { characterLength } from "@/lib/text-length";

import { submitReportAnswer } from "./actions";
import { initialReportAnswerFormState, REPORT_ANSWER_MESSAGES } from "./state";

// 商品の報告に答えるフォーム。理由の欄は、「問題ありません」を選んだときだけ出す。
// 送信の間は押せなくし、続けて2回送られないようにする。2回送られても、最初の答えが残る(データベースの関数)。
export function AnswerForm({
  reportId,
  answers,
  maxLength,
}: {
  reportId: string;
  answers: readonly RadioOption[];
  maxLength: number;
}) {
  const [state, formAction, pending] = useActionState(
    submitReportAnswer,
    initialReportAnswerFormState,
  );
  const [answer, setAnswer] = useState<string>();
  const [reason, setReason] = useState("");
  // 送ったあとに直したら、赤い文字を消す(送り直す前に、まだ誤りがあるように見せないため)。
  const [edited, setEdited] = useState(false);
  const length = characterLength(normalizeNewlines(reason).trim());
  const answerError =
    state.status === "invalid_answer" && !edited
      ? REPORT_ANSWER_MESSAGES.answer_required
      : undefined;
  const reasonError =
    state.status === "invalid_reason" && !edited
      ? length > maxLength
        ? REPORT_ANSWER_MESSAGES.reason_too_long
        : REPORT_ANSWER_MESSAGES.reason_required
      : undefined;
  const reasonId = "report-answer-reason";

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        setEdited(false);
        submitWithoutReset(formAction)(event);
      }}
      className="mt-6 space-y-6"
      noValidate
    >
      <input type="hidden" name="reportId" value={reportId} />
      <RadioGroup
        id="report-answer"
        name="answer"
        legend="答え"
        options={answers}
        value={answer}
        onChange={(value) => {
          setAnswer(value);
          setEdited(true);
        }}
        required
        error={
          answerError ? <span role="alert">{answerError}</span> : undefined
        }
      />
      {answer === "no_problem" ? (
        <Field
          id={reasonId}
          label="問題がない理由"
          required
          count={{ length, max: maxLength }}
          error={
            reasonError ? <span role="alert">{reasonError}</span> : undefined
          }
        >
          <Textarea
            id={reasonId}
            name="reason"
            rows={4}
            required
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setEdited(true);
            }}
            aria-invalid={reasonError !== undefined}
            aria-describedby={fieldDescribedBy(reasonId, {
              count: true,
              error: reasonError,
            })}
          />
        </Field>
      ) : null}
      <div>
        <p className="text-note text-text-muted">
          送ったあとは、答えを変えられません。
        </p>
        <button
          type="submit"
          disabled={pending}
          className={`mt-2 ${buttonClass({ fullWidth: true })}`}
        >
          {pending ? "送信しています" : "答えを送る"}
        </button>
      </div>
    </form>
  );
}
