"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { MoveAfterLogin, ScriptedMarker } from "@/components/move-after-login";
import { PasswordInput } from "@/components/password-input";

import { submitLogin } from "./actions";
import { initialLoginFormState, type LoginFormState } from "./state";
import { buttonClass } from "@/components/button";
import { Field, fieldDescribedBy, INPUT_CLASS } from "@/components/field";
import { errorCountTitle, Notice } from "@/components/notice";

// ログインのフォーム(SCR-024)。ログインできたときは、入口が返した移り先へ、ページを読み込み直して移る(Issue #284)。
// メールアドレスかパスワードが違うときと、ログインを受け付けないアカウントのときは、同じ表示にする(AUTH-012)。
// メールアドレスは、状態(useState)で持ち、誤りを返したときに消さない。パスワードは、送るたびに空に戻す。
// 画面のスクリプトが動く前に送られたときは、ページ全体が作り直される。そのときは、入口が返したメールアドレスを、
// 最初の値にする(スマートフォンで、読み込みの途中に送られることがあるため)。
// 入力欄の ID には、フォームごとの接頭辞を付ける。Next.js は、前に開いたページを見えない状態で残すため、
// ページをまたいで ID が重なると、ラベルが見えないページの入力欄を指すためである。
export function LoginForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState(
    submitLogin,
    initialLoginFormState,
  );
  const [email, setEmail] = useState("email" in state ? state.email : "");
  const message = alertMessage(state);
  const missing = state.status === "invalid" ? state.missing : [];
  const emailError = missing.includes("email")
    ? "メールアドレスを入力してください。"
    : undefined;
  const passwordError = missing.includes("password")
    ? "パスワードを入力してください。"
    : undefined;

  if (state.status === "logged_in") {
    return <MoveAfterLogin to={state.to} />;
  }

  return (
    <form action={formAction} className="mt-6 space-y-6" noValidate>
      <ScriptedMarker />
      <input type="hidden" name="next" value={next} />

      <Field
        id="login-email"
        label="メールアドレス"
        required
        error={emailError}
      >
        <input
          id="login-email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={emailError ? true : undefined}
          aria-describedby={fieldDescribedBy("login-email", {
            error: emailError,
          })}
          className={INPUT_CLASS}
        />
      </Field>

      <Field
        id="login-password"
        label="パスワード"
        required
        error={passwordError}
      >
        <PasswordInput
          id="login-password"
          name="password"
          autoComplete="current-password"
          required
          aria-invalid={passwordError ? true : undefined}
          aria-describedby={fieldDescribedBy("login-password", {
            error: passwordError,
          })}
          className={INPUT_CLASS}
        />
      </Field>

      {missing.length > 0 && (
        <Notice
          kind="error"
          title={errorCountTitle(missing.length, { allMissing: true })}
        />
      )}
      {message && <Notice kind="error">{message}</Notice>}

      <button
        type="submit"
        disabled={pending}
        className={buttonClass({ fullWidth: true })}
      >
        {pending ? "送信しています" : "ログインする"}
      </button>

      <p className="text-center">
        <Link
          href="/password-reset"
          className="text-brand underline hover:text-brand-dark"
        >
          パスワードを忘れたとき
        </Link>
      </p>

      <p className="text-center">
        <Link
          href="/signup"
          className="text-brand underline hover:text-brand-dark"
        >
          会員の登録はこちら
        </Link>
      </p>
    </form>
  );
}

function alertMessage(state: LoginFormState): string | null {
  switch (state.status) {
    case "idle":
    case "logged_in":
      return null;
    case "invalid":
      // 空だった欄は、画面の上の帯と欄の下で示す
      return null;
    case "failed":
      return "メールアドレスかパスワードが正しくありません。";
    case "locked":
      return "パスワードの間違いが続いたため、このメールアドレスでのログインを30分止めています。パスワードを忘れたときは、再設定してください。";
    case "rate_limited":
    case "rejected":
      return "送信を受け付けられませんでした。時間をおいて、もう一度お試しください。";
  }
}
