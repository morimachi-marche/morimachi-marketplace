"use client";

import { useActionState, useState } from "react";

import { buttonClass } from "@/components/button";
import { Field, fieldDescribedBy } from "@/components/field";
import { submitWithoutReset } from "@/components/form-submit";
import { Textarea } from "@/components/textarea";
import { normalizeNewlines } from "@/lib/newlines";
import { characterLength } from "@/lib/text-length";

// 修正が済んでいないことを伝えるフォームの状態。invalid_body は、内容が空か、長すぎるとき。
export type UnresolvedNoteFormState = { status: "idle" | "invalid_body" };

export const initialUnresolvedNoteFormState: UnresolvedNoteFormState = {
  status: "idle",
};

// 修正が済んでいないことを、森びとに伝えるフォーム(SCR-048、SCR-049。Issue #478)。商品と、森びとのページで、同じ形で使う。
// 内容は必須で、上限は maxLength 文字。誤りを返したときは、入れた内容を入力欄に残す。送信の間は押せなくする。
// fields は、伝える相手(商品か森びと)の id、公開停止の記録の id、画面に示していた報告の日時で、そのまま送る。
// 画面を開いたあとに森びとがもう一度報告したときに、確認していない修正に答えないよう、データベースが、報告の日時を確かめる。
export function UnresolvedNoteForm({
  action,
  fields,
  maxLength,
}: {
  action: (
    previous: UnresolvedNoteFormState,
    formData: FormData,
  ) => Promise<UnresolvedNoteFormState>;
  fields: Record<string, string>;
  maxLength: number;
}) {
  const [state, formAction, pending] = useActionState(
    action,
    initialUnresolvedNoteFormState,
  );
  const [body, setBody] = useState("");
  // 送ったあとに内容を変えたら、赤い文字を消す(送り直す前に、まだ誤りがあるように見せないため)。
  const [edited, setEdited] = useState(false);
  const length = characterLength(normalizeNewlines(body).trim());
  const error =
    state.status === "invalid_body" && !edited
      ? length > maxLength
        ? `${maxLength.toLocaleString("ja-JP")}文字までで入れてください。`
        : "まだ済んでいない点を入れてください。"
      : undefined;
  const id = "unresolved-note-body";

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        setEdited(false);
        submitWithoutReset(formAction)(event);
      }}
      className="mt-6 space-y-4"
      noValidate
    >
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Field
        id={id}
        label="まだ済んでいない点"
        required
        hint="森びとに、メールと、森びとの画面で、そのまま伝わります。どこが、まだ修正されていないかが分かるように書いてください。"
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
        修正が済んでいないことを伝える
      </button>
    </form>
  );
}
