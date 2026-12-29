"use client";

import { useActionState, useState } from "react";

import { buttonClass } from "@/components/button";
import { Field, fieldDescribedBy } from "@/components/field";
import { submitWithoutReset } from "@/components/form-submit";
import { Textarea } from "@/components/textarea";
import { normalizeNewlines } from "@/lib/newlines";
import { characterLength } from "@/lib/text-length";

import { submitProductHide, submitProductUnhide } from "../../actions";
import {
  initialProductHideFormState,
  PRODUCT_HIDE_MESSAGES,
} from "../../state";

const TEXTS = {
  hide: {
    action: submitProductHide,
    hint: "森びとに、メールと、商品の画面で、そのまま伝わります。どこを、どう修正すればよいかが分かるように書いてください。",
    button: "商品を公開停止にする",
  },
  unhide: {
    action: submitProductUnhide,
    hint: "森びとに、メールで、そのまま伝わります。",
    button: "公開停止を解除する",
  },
} as const;

// 商品を公開停止にする理由と、解除する理由のフォーム(SCR-049。FR-177、FR-221)。理由は必須で、上限は maxLength 文字。
// 誤りを返したときは、入れた理由を入力欄に残す。送信の間は押せなくし、続けて2回送られないようにする。
// 2回送られても、2回目は何も変えず、記録と通知は増えない(データベースの関数)。
export function ReasonForm({
  mode,
  productId,
  hideRecordId,
  maxLength,
}: {
  mode: keyof typeof TEXTS;
  productId: string;
  // 解除のときに、このページが示している公開停止の記録の id。公開停止にするときは、渡さない。
  hideRecordId?: string;
  maxLength: number;
}) {
  const texts = TEXTS[mode];
  const [state, formAction, pending] = useActionState(
    texts.action,
    initialProductHideFormState,
  );
  const [reason, setReason] = useState("");
  // 送ったあとに理由を変えたら、赤い文字を消す(送り直す前に、まだ誤りがあるように見せないため)。
  const [edited, setEdited] = useState(false);
  const length = characterLength(normalizeNewlines(reason).trim());
  const error =
    state.status === "invalid_reason" && !edited
      ? length > maxLength
        ? PRODUCT_HIDE_MESSAGES.reason_too_long
        : PRODUCT_HIDE_MESSAGES.reason_required
      : undefined;
  const id = "product-hide-reason";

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
      <input type="hidden" name="productId" value={productId} />
      {hideRecordId ? (
        <input type="hidden" name="hideRecordId" value={hideRecordId} />
      ) : null}
      <Field
        id={id}
        label="理由"
        required
        hint={texts.hint}
        count={{ length, max: maxLength }}
        error={error ? <span role="alert">{error}</span> : undefined}
      >
        <Textarea
          id={id}
          name="reason"
          rows={5}
          required
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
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
        className={buttonClass({
          variant: mode === "hide" ? "danger" : "primary",
          fullWidth: true,
        })}
      >
        {texts.button}
      </button>
    </form>
  );
}
