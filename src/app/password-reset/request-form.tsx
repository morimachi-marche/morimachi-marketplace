"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { submitPasswordResetRequest } from "./actions";
import { initialPasswordResetRequestFormState } from "./state";
import { buttonClass } from "@/components/button";
import { Field, fieldDescribedBy, INPUT_CLASS } from "@/components/field";
import { errorCountTitle, Notice } from "@/components/notice";

// パスワードの再設定の申し込みのフォーム(SCR-026)。loginPath は、戻り先のログインのページである(page.tsx)。
// 受け付けたときは、メールアドレスが登録されているかによらず、同じ表示にする(FR-152)。
// メールアドレスは、状態(useState)で持ち、誤りを返したときに消さない。画面のスクリプトが動く前に送られたときは、
// 入口が返したメールアドレスを、最初の値にする。
// 入力欄の ID には、フォームごとの接頭辞を付ける。Next.js は、前に開いたページを見えない状態で残すため、
// ページをまたいで ID が重なると、ラベルが見えないページの入力欄を指すためである。
export function PasswordResetRequestForm({ loginPath }: { loginPath: string }) {
  const [state, formAction, pending] = useActionState(
    submitPasswordResetRequest,
    initialPasswordResetRequestFormState,
  );
  const [email, setEmail] = useState(
    state.status === "invalid" || state.status === "rejected"
      ? state.email
      : "",
  );

  if (state.status === "accepted") {
    return (
      <div role="status" className="mt-6 space-y-3">
        <p className="font-bold">再設定のメールを送りました。</p>
        <p>
          登録されているメールアドレスのときは、再設定のリンクが届きます。リンクを開き、新しいパスワードを決めてください。リンクの期限は、1時間です。
        </p>
        <p className="text-note text-text-muted">
          メールが届かないときは、迷惑メールのフォルダを確かめてください。
        </p>
        <Link
          href={loginPath}
          className={`mt-3 ${buttonClass({ fullWidth: true })}`}
        >
          ログインのページへ
        </Link>
      </div>
    );
  }

  const emailError = state.status === "invalid";
  // 空のまま送られたときは、形の誤りではなく「入力してください」と示す(議事録_2026_1219)
  const emailErrorText = emailError
    ? email.trim() === ""
      ? "メールアドレスを入力してください。"
      : "メールアドレスの形が正しくありません。"
    : undefined;

  return (
    <form action={formAction} className="mt-6 space-y-6" noValidate>
      <p>
        登録したメールアドレスを入れてください。パスワードを再設定するリンクを、メールで送ります。
      </p>

      <Field
        id="password-reset-email"
        label="メールアドレス"
        required
        error={emailErrorText}
      >
        <input
          id="password-reset-email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={emailError}
          aria-describedby={fieldDescribedBy("password-reset-email", {
            error: emailErrorText,
          })}
          className={INPUT_CLASS}
        />
      </Field>

      {emailError && (
        <Notice
          kind="error"
          title={errorCountTitle(1, { allMissing: email.trim() === "" })}
        />
      )}
      {state.status === "rejected" && (
        <Notice kind="error">
          送信を受け付けられませんでした。時間をおいて、もう一度お試しください。
        </Notice>
      )}

      <button
        type="submit"
        disabled={pending}
        className={buttonClass({ fullWidth: true })}
      >
        {pending ? "送信しています" : "再設定のメールを送る"}
      </button>

      <p className="text-center">
        <Link
          href={loginPath}
          className="text-brand underline hover:text-brand-dark"
        >
          ログインのページへ戻る
        </Link>
      </p>
    </form>
  );
}
