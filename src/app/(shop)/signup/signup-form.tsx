"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { PasswordInput } from "@/components/password-input";
import type { RegistrationApplicationError } from "@/modules/account";

import { submitRegistrationApplication } from "./actions";
import { initialSignupFormState } from "./state";
import { buttonClass } from "@/components/button";
import { Checkbox } from "@/components/choice";
import { submitWithoutReset } from "@/components/form-submit";
import {
  Field,
  FieldError,
  fieldDescribedBy,
  INPUT_CLASS,
} from "@/components/field";
import { errorCountTitle, Notice } from "@/components/notice";
import { ErrorFieldLinks, SubmitResult } from "@/components/submit-result";

// 会員の登録の申し込みのフォーム(SCR-022)。
// 受け付けたときは、申し込まれたメールアドレスによらず、同じ表示にする(FR-142)。
// 入力は、状態(useState)で持つ。誤りを返したときに、入れた値を消さないためである
// (React は、フォームの action が終わると、状態で持たない入力を空に戻す)。
// 画面のスクリプトが動く前に送られたときは、ページ全体が作り直される。そのときは、入口が返した値を、
// 最初の値にする(スマートフォンで、読み込みの途中に送られることがあるため)。パスワードは、入れ直してもらう。
// 入力欄の ID には、フォームごとの接頭辞を付ける。Next.js は、前に開いたページを見えない状態で残すため、
// ページをまたいで ID が重なると、ラベルが見えないページの入力欄を指すためである。
export function SignupForm({
  passwordMinLength,
}: {
  passwordMinLength: number;
}) {
  const [state, formAction, pending] = useActionState(
    submitRegistrationApplication,
    initialSignupFormState,
  );
  const returnedInput =
    state.status === "invalid" || state.status === "rejected"
      ? state.input
      : undefined;
  const [email, setEmail] = useState(returnedInput?.email ?? "");
  const [password, setPassword] = useState("");
  const [agreedToTerms, setAgreedToTerms] = useState(
    returnedInput?.agreedToTerms ?? false,
  );
  // パスワードは、送った値を入口が返さないため、結果が返ったあとに変えたかどうかを持つ。
  const [passwordEditedAfter, setPasswordEditedAfter] = useState<
    typeof state | null
  >(null);

  if (state.status === "accepted") {
    return (
      <div role="status" className="mt-6 space-y-3">
        <p className="font-bold">確認のメールを送りました。</p>
        <p>
          メールのリンクを開き、「登録を完了する」を押すと、登録が完了します。リンクの期限は、1時間です。
        </p>
        <p className="text-note text-text-muted">
          メールが届かないときは、迷惑メールのフォルダを確かめてください。
        </p>
      </div>
    );
  }

  const errors = state.status === "invalid" ? state.errors : [];
  // 送ったあとに値を変えた欄は、赤い文字も、帯の項目の名前も、送り直す前に消す。
  const emailError =
    errors.includes("email_invalid") && email === returnedInput?.email;
  const passwordErrors =
    passwordEditedAfter === state
      ? []
      : errors.filter(
          (error) =>
            error === "password_too_short" || error === "password_too_long",
        );
  const termsError = errors.includes("terms_not_agreed") && !agreedToTerms;

  // 空のまま送られた欄は、形の誤りではなく「入力してください」と示す(議事録_2026_1219)。
  // 送られた値は、入口が返す(パスワードは返さないため、空かどうかは、手元の値で見る)。
  const emailMissing = emailError && (returnedInput?.email ?? "") === "";
  const passwordMissing = passwordErrors.length > 0 && password === "";
  const emailErrorText = emailError
    ? emailMissing
      ? "メールアドレスを入力してください。"
      : errorMessage("email_invalid")
    : undefined;
  const passwordErrorText =
    passwordErrors.length > 0
      ? passwordMissing
        ? "パスワードを入力してください。"
        : passwordErrors.map((error) => errorMessage(error)).join("")
      : undefined;
  const passwordHint = `${passwordMinLength}文字以上にしてください。`;
  const errorFields = [
    ...(emailError ? [{ id: "signup-email", label: "メールアドレス" }] : []),
    ...(passwordErrors.length > 0
      ? [{ id: "signup-password", label: "パスワード" }]
      : []),
    ...(termsError
      ? [{ id: "signup-agreedToTerms", label: "規約への同意" }]
      : []),
  ];
  const allMissing =
    (!emailError || emailMissing) &&
    (passwordErrors.length === 0 || passwordMissing);

  return (
    <form
      action={formAction}
      onSubmit={submitWithoutReset(formAction)}
      className="mt-6 space-y-6"
      noValidate
    >
      <Field
        id="signup-email"
        label="メールアドレス"
        required
        error={emailErrorText}
      >
        <input
          id="signup-email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={emailError}
          aria-describedby={fieldDescribedBy("signup-email", {
            error: emailErrorText,
          })}
          className={INPUT_CLASS}
        />
      </Field>

      <Field
        id="signup-password"
        label="パスワード"
        required
        hint={passwordHint}
        error={passwordErrorText}
      >
        <PasswordInput
          id="signup-password"
          name="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            setPasswordEditedAfter(state);
          }}
          aria-invalid={passwordErrors.length > 0}
          aria-describedby={fieldDescribedBy("signup-password", {
            hint: passwordHint,
            error: passwordErrorText,
          })}
          className={INPUT_CLASS}
        />
      </Field>

      <div>
        <Checkbox
          id="signup-agreedToTerms"
          name="agreedToTerms"
          required
          checked={agreedToTerms}
          onChange={(event) => setAgreedToTerms(event.target.checked)}
          error={termsError}
          aria-describedby={termsError ? "signup-terms-error" : undefined}
          label={
            <>
              <Link
                href="/terms"
                target="_blank"
                className="text-brand underline hover:text-brand-dark"
              >
                利用規約
              </Link>
              と
              <Link
                href="/privacy"
                target="_blank"
                className="text-brand underline hover:text-brand-dark"
              >
                プライバシーポリシー
              </Link>
              に同意する
            </>
          }
        />
        {termsError && (
          <FieldError id="signup-terms-error">
            {errorMessage("terms_not_agreed")}
          </FieldError>
        )}
      </div>

      <SubmitResult pending={pending}>
        {state.status === "rejected" && (
          <Notice kind="error">
            送信を受け付けられませんでした。時間をおいて、もう一度お試しください。
          </Notice>
        )}
        {errorFields.length > 0 && (
          <Notice
            kind="error"
            title={errorCountTitle(errorFields.length, { allMissing })}
          >
            <ErrorFieldLinks fields={errorFields} />
          </Notice>
        )}
      </SubmitResult>
      <button
        type="submit"
        disabled={pending}
        className={buttonClass({ fullWidth: true })}
      >
        {pending ? "送信しています" : "登録を申し込む"}
      </button>
    </form>
  );
}

function errorMessage(error: RegistrationApplicationError): string {
  switch (error) {
    case "email_invalid":
      return "メールアドレスの形が正しくありません。";
    case "password_too_short":
      return "パスワードが短すぎます。";
    case "password_too_long":
      return "パスワードが長すぎます。短くしてください。";
    case "terms_not_agreed":
      return "利用規約とプライバシーポリシーに同意してください。";
  }
}
