"use client";

import { useActionState } from "react";

import { PasswordInput } from "@/components/password-input";

import { submitWithdrawal } from "./actions";
import { initialWithdrawalFormState, type WithdrawalFormState } from "./state";
import { Field, fieldDescribedBy, INPUT_CLASS } from "@/components/field";
import { errorCountTitle, Notice } from "@/components/notice";
import { buttonClass } from "@/components/button";

// 退会のフォーム(SCR-031)。退会の前に、パスワードを入れ直してもらう(AUTH-045)。
// 退会できたときは、入口が完了のページへ移す。パスワードは、送るたびに空に戻す。
export function WithdrawForm() {
  const [state, formAction, pending] = useActionState(
    submitWithdrawal,
    initialWithdrawalFormState,
  );
  const message = alertMessage(state);
  // invalid は、パスワードが空のときだけ返る
  const passwordMissing = state.status === "invalid";

  return (
    <form action={formAction} className="mt-6 space-y-6" noValidate>
      <Field
        id="withdraw-password"
        label="パスワード"
        required
        error={passwordMissing ? "パスワードを入力してください。" : undefined}
      >
        <PasswordInput
          id="withdraw-password"
          name="password"
          autoComplete="current-password"
          required
          aria-invalid={passwordMissing || undefined}
          aria-describedby={fieldDescribedBy("withdraw-password", {
            error: passwordMissing,
          })}
          className={INPUT_CLASS}
        />
      </Field>

      {passwordMissing && (
        <Notice kind="error" title={errorCountTitle(1, { allMissing: true })} />
      )}
      {message && <Notice kind="error">{message}</Notice>}

      <button
        type="submit"
        disabled={pending}
        className={buttonClass({ variant: "danger", fullWidth: true })}
      >
        {pending ? "送信しています" : "退会する"}
      </button>
    </form>
  );
}

function alertMessage(state: WithdrawalFormState): string | null {
  switch (state.status) {
    case "idle":
      return null;
    case "invalid":
      // 空のまま送られたパスワードは、画面の上の帯と欄の下で示す
      return null;
    case "failed":
      return "パスワードが正しくありません。";
    case "locked":
      return "パスワードの間違いが続いたため、30分止めています。時間をおいて、もう一度お試しください。";
    case "rate_limited":
      return "送信を受け付けられませんでした。時間をおいて、もう一度お試しください。";
    case "not_allowed":
      return "森びととして登録しているアカウントは、今は退会できません。";
  }
}
