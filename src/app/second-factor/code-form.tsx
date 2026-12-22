"use client";

import { useActionState } from "react";

import { MoveAfterLogin, ScriptedMarker } from "@/components/move-after-login";

import { submitSecondFactorCode } from "./actions";
import {
  initialSecondFactorCodeFormState,
  type SecondFactorCodeFormState,
} from "./state";
import { buttonClass } from "@/components/button";
import { Field, INPUT_CLASS } from "@/components/field";
import { Notice } from "@/components/notice";

// 2段階認証の確認のフォーム(SCR-025)。認証アプリに表示された6桁のコードを入れる(基本設計書の AUTH-022)。
// next は、2段階目を終えたあとに戻るページである(会員だけ)。
// 入力欄の ID には、フォームごとの接頭辞を付ける。Next.js は、前に開いたページを見えない状態で残すため、
// ページをまたいで ID が重なると、ラベルが見えないページの入力欄を指すためである。
export function SecondFactorCodeForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState(
    submitSecondFactorCode,
    initialSecondFactorCodeFormState,
  );
  const message = alertMessage(state);

  if (state.status === "verified") {
    return <MoveAfterLogin to={state.to} />;
  }

  return (
    <form action={formAction} className="mt-6 space-y-6" noValidate>
      <ScriptedMarker />

      <input type="hidden" name="next" value={next} />

      <Field
        id="second-factor-code"
        label="認証アプリに表示されている6桁のコード"
        required
      >
        <input
          id="second-factor-code"
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          className={`${INPUT_CLASS} tracking-widest`}
        />
      </Field>

      {message && <Notice kind="error">{message}</Notice>}

      <button
        type="submit"
        disabled={pending}
        className={buttonClass({ fullWidth: true })}
      >
        {pending ? "確認しています" : "確認する"}
      </button>
    </form>
  );
}

function alertMessage(state: SecondFactorCodeFormState): string | null {
  switch (state.status) {
    case "idle":
    case "verified":
      return null;
    case "invalid_code":
      return "コードが正しくありません。認証アプリに表示されている、いまのコードを入れてください。";
    case "locked":
      return "コードの間違いが続いたため、30分止めています。時間をおいてお試しください。パスワードを再設定すると、すぐにやり直せます。";
    case "failed":
      return "ログインを続けられませんでした。ログアウトして、もう一度ログインしてください。";
    case "rate_limited":
    case "rejected":
      return "送信を受け付けられませんでした。時間をおいて、もう一度お試しください。";
  }
}
