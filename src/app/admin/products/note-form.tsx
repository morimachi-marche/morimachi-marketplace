"use client";

import { useActionState, useState } from "react";

import { buttonClass } from "@/components/button";
import { Field, fieldDescribedBy } from "@/components/field";
import { submitWithoutReset } from "@/components/form-submit";
import { Textarea } from "@/components/textarea";
import { normalizeNewlines } from "@/lib/newlines";
import { characterLength } from "@/lib/text-length";

import { submitProductNote } from "./actions";
import { initialProductNoteFormState, PRODUCT_NOTE_MESSAGES } from "./state";

// 気づいた点を森びとに伝えるフォーム(SCR-049。Issue #466)。内容は必須で、上限は maxLength 文字。
// 誤りを返したときは、入れた内容を入力欄に残す。送信の間は押せなくし、続けて2回送られないようにする。
// 2回送られても、2回目は何も変えず、記録と通知は増えない(データベースの関数)。
export function NoteForm({
  productId,
  maxLength,
}: {
  productId: string;
  maxLength: number;
}) {
  const [state, formAction, pending] = useActionState(
    submitProductNote,
    initialProductNoteFormState,
  );
  const [body, setBody] = useState("");
  // 送ったあとに内容を変えたら、赤い文字を消す(送り直す前に、まだ誤りがあるように見せないため)。
  const [edited, setEdited] = useState(false);
  const length = characterLength(normalizeNewlines(body).trim());
  const error =
    state.status === "invalid_body" && !edited
      ? length > maxLength
        ? PRODUCT_NOTE_MESSAGES.body_too_long
        : PRODUCT_NOTE_MESSAGES.body_required
      : undefined;
  const id = "product-note-body";

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        setEdited(false);
        submitWithoutReset(formAction)(event);
      }}
      className="mt-4 space-y-4"
      noValidate
    >
      <input type="hidden" name="productId" value={productId} />
      <Field
        id={id}
        label="気づいた点"
        required
        hint="森びとに、メールと、森びとの画面で、そのまま伝わります。どこが、どう気になったかが分かるように書いてください。"
        count={{ length, max: maxLength }}
        error={error ? <span role="alert">{error}</span> : undefined}
      >
        <Textarea
          id={id}
          name="body"
          rows={5}
          required
          value={body}
          onChange={(event) => {
            setBody(event.target.value);
            setEdited(true);
          }}
          aria-invalid={error !== undefined}
          aria-describedby={fieldDescribedBy(id, {
            hint: true,
            count: true,
            error,
          })}
        />
      </Field>
      <button
        type="submit"
        disabled={pending}
        className={buttonClass({ fullWidth: true })}
      >
        森びとに伝える
      </button>
    </form>
  );
}
