"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { PasswordInput } from "@/components/password-input";

import { submitConsent } from "./actions";
import { InvitationMessage } from "./invitation-message";
import { type ConsentFormError, initialConsentFormState } from "./state";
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

// 招待への同意のフォーム(SCR-032。FR-002、FR-003、FR-212、FR-255)。リンクの値を hidden に入れ、入口を呼ぶ(AUTH-017)。
// hasMember は、ページを開いたときに、招待されたメールアドレスの会員がいたかである。いないときだけ、パスワードを決める欄と、
// 購入者向けの利用規約とプライバシーポリシーへの同意の欄を出す。
// 同意のチェックは、状態(useState)で持つ。誤りを返したときに、入れた値を消さないためである。パスワードは、入れ直してもらう。
// 入力欄の ID には、フォームごとの接頭辞を付ける。Next.js は、前に開いたページを見えない状態で残すため、
// ページをまたいで ID が重なると、ラベルが見えないページの入力欄を指すためである。
export function ConsentForm({
  token,
  email,
  hasMember,
  passwordMinLength,
}: {
  token: string;
  email: string;
  hasMember: boolean;
  passwordMinLength: number;
}) {
  const [state, formAction, pending] = useActionState(
    submitConsent,
    initialConsentFormState,
  );
  const returnedInput = state.status === "invalid" ? state.input : undefined;
  const [password, setPassword] = useState("");
  const [agreedToProducerTerms, setAgreedToProducerTerms] = useState(
    returnedInput?.agreedToProducerTerms ?? false,
  );
  const [agreedToBuyerTerms, setAgreedToBuyerTerms] = useState(
    returnedInput?.agreedToBuyerTerms ?? false,
  );

  // パスワードは、送った値を入口が返さないため、結果が返ったあとに変えたかどうかを持つ。
  const [passwordEditedAfter, setPasswordEditedAfter] = useState<
    typeof state | null
  >(null);

  if (state.status !== "idle" && state.status !== "invalid") {
    return <InvitationMessage status={state.status} />;
  }

  const errors = state.status === "invalid" ? state.errors : [];
  // 送ったあとに値を変えた欄は、赤い文字も、帯の項目の名前も、送り直す前に消す。
  const passwordErrors =
    passwordEditedAfter === state
      ? []
      : errors.filter(
          (error) =>
            error === "password_too_short" || error === "password_too_long",
        );
  const buyerTermsMissing = !hasMember && !agreedToBuyerTerms;
  const termsError =
    errors.includes("terms_not_agreed") &&
    (buyerTermsMissing || !agreedToProducerTerms);
  // 空のまま送られたパスワードは、「入力してください」と示す(議事録_2026_1219)
  const passwordMissing = passwordErrors.length > 0 && password === "";
  const passwordHint = `${passwordMinLength}文字以上にしてください。`;
  const passwordErrorText =
    passwordErrors.length > 0
      ? passwordMissing
        ? "パスワードを入力してください。"
        : passwordErrors.map((error) => errorMessage(error)).join("")
      : undefined;
  const errorFields = [
    ...(passwordErrors.length > 0
      ? [{ id: "producer-consent-password", label: "パスワード" }]
      : []),
    ...(termsError
      ? [
          {
            id: buyerTermsMissing
              ? "producer-consent-agreedToBuyerTerms"
              : "producer-consent-agreedToProducerTerms",
            label: "規約への同意",
          },
        ]
      : []),
  ];

  return (
    <form
      action={formAction}
      onSubmit={submitWithoutReset(formAction)}
      className="mt-6 space-y-6"
      noValidate
    >
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="newMember" value={String(!hasMember)} />

      <div className="space-y-2">
        <p>
          <span className="font-bold">{email}</span>{" "}
          に、森びととしての登録の招待が届いています。
        </p>
        {hasMember ? (
          <p>
            同意すると、このメールアドレスの会員のアカウントで、森びととして登録します。登録すると、このアカウントのログインはすべて終わります。次のログインで、2段階認証の設定を求めます。
          </p>
        ) : (
          <p>
            パスワードを決めて同意すると、このメールアドレスで会員のアカウントを作り、森びととして登録します。同じアカウントで、買い物もできます。ログインのときに、2段階認証の設定を求めます。
          </p>
        )}
      </div>

      {!hasMember && (
        <Field
          id="producer-consent-password"
          label="パスワード"
          required
          hint={passwordHint}
          error={passwordErrorText}
        >
          <PasswordInput
            id="producer-consent-password"
            name="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setPasswordEditedAfter(state);
            }}
            aria-invalid={passwordErrors.length > 0}
            aria-describedby={fieldDescribedBy("producer-consent-password", {
              hint: passwordHint,
              error: passwordErrorText,
            })}
            className={INPUT_CLASS}
          />
        </Field>
      )}

      <div>
        {!hasMember && (
          <Checkbox
            id="producer-consent-agreedToBuyerTerms"
            name="agreedToBuyerTerms"
            required
            checked={agreedToBuyerTerms}
            onChange={(event) => setAgreedToBuyerTerms(event.target.checked)}
            error={termsError && !agreedToBuyerTerms}
            aria-describedby={
              termsError ? "producer-consent-terms-error" : undefined
            }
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
        )}
        <Checkbox
          id="producer-consent-agreedToProducerTerms"
          name="agreedToProducerTerms"
          required
          checked={agreedToProducerTerms}
          onChange={(event) => setAgreedToProducerTerms(event.target.checked)}
          error={termsError && !agreedToProducerTerms}
          aria-describedby={
            termsError ? "producer-consent-terms-error" : undefined
          }
          label={
            <>
              <Link
                href="/producer-terms"
                target="_blank"
                className="text-brand underline hover:text-brand-dark"
              >
                利用規約(販売者向け)
              </Link>
              に同意する
            </>
          }
        />
        {termsError && (
          <FieldError id="producer-consent-terms-error">
            {errorMessage("terms_not_agreed")}
          </FieldError>
        )}
      </div>

      <SubmitResult pending={pending}>
        {errorFields.length > 0 && (
          <Notice
            kind="error"
            title={errorCountTitle(errorFields.length, {
              allMissing: passwordErrors.length === 0 || passwordMissing,
            })}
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
        {pending ? "送信しています" : "同意して、森びととして登録する"}
      </button>
    </form>
  );
}

function errorMessage(error: ConsentFormError): string {
  switch (error) {
    case "password_too_short":
      return "パスワードが短すぎます。";
    case "password_too_long":
      return "パスワードが長すぎます。短くしてください。";
    case "terms_not_agreed":
      return "利用規約に同意してください。";
  }
}
