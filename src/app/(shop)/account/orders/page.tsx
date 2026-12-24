import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { requireLoggedInMember } from "@/lib/current-member";
import { isActiveProducerMember } from "@/modules/producer";

import { AccountNav } from "../account-nav";
import { submitLogout } from "../actions";
import { buttonClass } from "@/components/button";

export const metadata: Metadata = {
  title: "注文履歴",
};

const path = "/account/orders";

// 注文の履歴(SCR-029)。購入者の画面の最初のページで、ログインのあとに移る(画面遷移図)。
// ログインしていない人は、ログインのページへ移る。
// 注文の一覧は、注文の機能で作る。それまでは、会員の注文はないため、注文がないことを示す。
// 生産者の役割がある会員には、生産者の画面へのリンクを示す(FR-148)。ページの上の枠のメニューにも、同じリンクがある。役割は、求めのたびにデータベースで確かめる(AUTH-030)。
export default function OrdersPage() {
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      <h1 className="font-heading text-title">注文履歴</h1>
      <AccountNav current={path} />
      {/* ログインの状態は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <Orders />
      </Suspense>
    </main>
  );
}

async function Orders() {
  const member = await requireLoggedInMember(path);
  const isProducer = await isActiveProducerMember(member);
  return (
    <>
      {isProducer && (
        <p className="mt-6">
          <Link
            href="/producer"
            className="font-bold text-brand underline hover:text-brand-dark"
          >
            森びとの画面へ
          </Link>
        </p>
      )}
      <p className="mt-6">注文はありません。</p>
      <form action={submitLogout} className="mt-10">
        <button
          type="submit"
          className={buttonClass({ variant: "outline", fullWidth: true })}
        >
          ログアウトする
        </button>
      </form>
    </>
  );
}
