import type { Metadata } from "next";
import Link from "next/link";

import { LOGIN_PATH } from "@/modules/account";
import { buttonClass } from "@/components/button";

export const metadata: Metadata = {
  title: "森びととして登録しました",
};

// 招待への同意の完了(SCR-032)。同意すると、その会員のログインの状態をすべて終わらせるため(FR-253)、
// ログインが要らないページにし、決まった文だけを示す。
export default function ProducerInvitationDonePage() {
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      <h1 className="font-heading text-title">森びととして登録しました</h1>
      <div className="mt-6 space-y-3">
        <p>招待されたメールアドレスと、パスワードで、ログインしてください。</p>
        <p>
          森びとのアカウントは、2段階認証が要ります。ログインのときに、登録したメールアドレスに、2段階認証の設定のためのリンクを送ります。
        </p>
      </div>
      <Link
        href={LOGIN_PATH}
        className={`mt-6 ${buttonClass({ fullWidth: true })}`}
      >
        ログインのページへ
      </Link>
    </main>
  );
}
