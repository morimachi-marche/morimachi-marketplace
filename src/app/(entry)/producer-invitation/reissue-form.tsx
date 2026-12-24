"use client";

import { useActionState } from "react";

import { submitReissue } from "./actions";
import { InvitationMessage } from "./invitation-message";
import { initialReissueFormState } from "./state";
import { buttonClass } from "@/components/button";
import { Notice } from "@/components/notice";

// 期限の過ぎたリンクのページの、新しいリンクを送らせるフォーム(SCR-032。FR-229)。
// メールアドレスは入れさせず、リンクの値を hidden に入れて送る。新しいリンクは、招待されたメールアドレスにだけ届く。
export function ReissueForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState(
    submitReissue,
    initialReissueFormState,
  );

  switch (state.status) {
    case "sent":
      return (
        <div role="status" className="mt-6 space-y-3">
          <p className="font-bold">新しいリンクのメールを送りました。</p>
          <p>
            招待されたメールアドレスに届いたメールのリンクを開いてください。リンクの期限は、リンクが作られてから1時間です。
          </p>
          <p className="text-note text-text-muted">
            メールが届かないときは、迷惑メールのフォルダを確かめてください。
          </p>
        </div>
      );
    case "usable":
      return (
        <div role="status" className="mt-6 space-y-3">
          <p className="font-bold">このリンクは、まだ使えます。</p>
          <p>このページを開き直してください。</p>
        </div>
      );
    case "superseded":
    case "used":
    case "cancelled":
    case "refused":
    case "not_found":
      return <InvitationMessage status={state.status} />;
    case "idle":
    case "rejected":
      return (
        <>
          <InvitationMessage status="expired" />
          <form action={formAction} className="mt-6 space-y-3">
            <input type="hidden" name="token" value={token} />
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
              {pending ? "送信しています" : "新しいリンクを送る"}
            </button>
          </form>
        </>
      );
  }
}
