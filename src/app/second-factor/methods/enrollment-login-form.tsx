"use client";

import { useActionState, useState } from "react";

import { PasswordInput } from "@/components/password-input";

import { submitEnrollmentLogin } from "./actions";
import {
  type EnrollmentLoginFormState,
  initialEnrollmentLoginFormState,
} from "./state";
import { buttonClass } from "@/components/button";
import { Field, INPUT_CLASS } from "@/components/field";
import { Notice } from "@/components/notice";

// リンクを開いた画面で、パスワードを確かめるフォーム(SCR-028、FR-247)。
// この画面でパスワードをまだ確かめていないとき(パスワードを入れた端末と別の端末でリンクを開いたときなど)に示す。
// 入力欄の ID には、フォームごとの接頭辞を付ける(src/app/admin/login/login-form.tsx と同じ理由)。
export function EnrollmentLoginForm({ linkToken }: { linkToken: string }) {
  const [state, formAction, pending] = useActionState(
    submitEnrollmentLogin,
    initialEnrollmentLoginFormState,
  );
  const [email, setEmail] = useState(
    state.status === "idle" ? "" : state.email,
  );
  const message = alertMessage(state);

  return (
    <form action={formAction} className="mt-6 space-y-6" noValidate>
      <p>
        認証アプリを登録する前に、このアカウントのメールアドレスとパスワードを入れてください。
      </p>

      <input type="hidden" name="token" value={linkToken} />

      <Field id="enrollment-login-email" label="メールアドレス" required>
        <input
          id="enrollment-login-email"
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

      <Field id="enrollment-login-password" label="パスワード" required>
        <PasswordInput
          id="enrollment-login-password"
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
        {pending ? "送信しています" : "次へ"}
      </button>
    </form>
  );
}

function alertMessage(state: EnrollmentLoginFormState): string | null {
  switch (state.status) {
    case "idle":
      return null;
    case "invalid":
      return "メールアドレスとパスワードを入れてください。";
    case "failed":
      return "メールアドレスかパスワードが正しくありません。";
    case "locked":
      return "パスワードの間違いが続いたため、このメールアドレスでのログインを30分止めています。";
    case "link_unusable":
      return "このリンクは使えません。もう一度ログインすると、新しいリンクを送ります。";
    case "rate_limited":
    case "rejected":
      return "送信を受け付けられませんでした。時間をおいて、もう一度お試しください。";
  }
}
