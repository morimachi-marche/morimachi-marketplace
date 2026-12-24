"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { MoveAfterLogin, ScriptedMarker } from "@/components/move-after-login";
import { PasswordInput } from "@/components/password-input";
import { buttonClass } from "@/components/button";
import { Field, INPUT_CLASS } from "@/components/field";
import { Notice } from "@/components/notice";
import { TEXT_LINK_CLASS } from "@/components/text-link";

import { submitAdminLogin } from "./actions";
import { type AdminLoginFormState, initialAdminLoginFormState } from "./state";

// 管理者のログインのフォーム(SCR-044)。作りは、会員のログインのフォーム(src/app/(entry)/login/login-form.tsx)と同じである。
// 会員の登録へのリンクは置かない(管理者は、会員の登録をしない)。
// 入力欄の ID には、フォームごとの接頭辞を付ける。Next.js は、前に開いたページを見えない状態で残すため、
// ページをまたいで ID が重なると、ラベルが見えないページの入力欄を指すためである。
export function AdminLoginForm() {
  const [state, formAction, pending] = useActionState(
    submitAdminLogin,
    initialAdminLoginFormState,
  );
  const [email, setEmail] = useState("email" in state ? state.email : "");
  const message = alertMessage(state);

  if (state.status === "logged_in") {
    return <MoveAfterLogin to={state.to} />;
  }

  return (
    <form action={formAction} className="mt-6 space-y-6" noValidate>
      <ScriptedMarker />

      <Field id="admin-login-email" label="メールアドレス" required>
        <input
          id="admin-login-email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className={INPUT_CLASS}
        />
      </Field>

      <Field id="admin-login-password" label="パスワード" required>
        <PasswordInput
          id="admin-login-password"
          name="password"
          autoComplete="current-password"
          required
          className={INPUT_CLASS}
        />
      </Field>

      {message && <Notice kind="error">{message}</Notice>}

      <button
        type="submit"
        disabled={pending}
        className={buttonClass({ fullWidth: true })}
      >
        {pending ? "送信しています" : "ログインする"}
      </button>

      <p className="text-center">
        <Link href="/password-reset?from=admin" className={TEXT_LINK_CLASS}>
          パスワードを忘れたとき
        </Link>
      </p>
    </form>
  );
}

function alertMessage(state: AdminLoginFormState): string | null {
  switch (state.status) {
    case "idle":
    case "logged_in":
      return null;
    case "invalid":
      return "メールアドレスとパスワードを入れてください。";
    case "failed":
      return "メールアドレスかパスワードが正しくありません。";
    case "locked":
      return "パスワードの間違いが続いたため、このメールアドレスでのログインを30分止めています。パスワードを忘れたときは、再設定してください。";
    case "rate_limited":
    case "rejected":
      return "送信を受け付けられませんでした。時間をおいて、もう一度お試しください。";
  }
}
