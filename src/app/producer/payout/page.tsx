import type { Metadata } from "next";
import { Suspense } from "react";

import { Notice } from "@/components/notice";
import { BackLink } from "@/components/text-link";
import { requireProducer } from "@/lib/current-producer";

import { payoutStateOf } from "../payout-state";
import {
  PRODUCER_PAYOUT_PATH,
  PRODUCER_SETTINGS_PATH,
} from "../producer-paths";
import {
  PreparingStripeAccount,
  ProducerStripeSection,
} from "../stripe-section";

export const metadata: Metadata = {
  title: "売上の受け取り",
};

// 売上の受け取り(SCR-040、SCR-041)。生産者が、売上を受け取るために Stripe に出す情報(本人確認、銀行口座)を登録し、
// 登録したあとは、同じページで、登録した情報を見て変更する(FR-010)。登録と設定を1つのページにまとめた(Issue #481)。
// どちらの部品を出すかは、サイトが最後に Stripe から読み直した状態で決める(payout-state.ts)。
// - 登録が済むまで(支払いの受け付けが有効になるまで): 登録の部品(IF-010)。部品の前に、用意するものを案内する(ADR-0009 の「影響とリスク」)。
// - 登録が済んだあと: アカウントの管理の部品(IF-011)と、書類の部品(IF-013)。Stripe が追加の情報を求めている間も、
//   銀行口座を変えられるよう、同じ部品を出す。求められた情報は、アカウントの管理の部品で入力できる。
// 入力した情報は、部品から Stripe に直接送られ、サイトは受け取らない(SYS-021)。
// 入力が終わったかは、部品からの合図ではなく、Stripe から読んだアカウントの状態で決める(IF-010)。
export default function ProducerPayoutPage() {
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      {/* ログインの状態と生産者の役割は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components)。
          見出しも中に置き、生産者でない会員には、生産者の画面の見出しを示さない */}
      <Suspense>
        <ProducerPayout />
      </Suspense>
    </main>
  );
}

async function ProducerPayout() {
  const { producer } = await requireProducer(PRODUCER_PAYOUT_PATH);
  const state = payoutStateOf(producer);
  return (
    <>
      <BackLink href={PRODUCER_SETTINGS_PATH}>基本設定に戻る</BackLink>
      <h1 className="mt-2 font-heading text-title">売上の受け取り</h1>
      {state === "preparing" ? (
        <PreparingStripeAccount />
      ) : state === "registered" || state === "update_required" ? (
        <>
          {state === "update_required" ? (
            <Notice kind="info" className="mt-6">
              <p>
                決済を扱う Stripe
                が、追加の情報の提出を求めています。下の欄で、求められている情報を確認し、入力してください。
              </p>
            </Notice>
          ) : null}
          <p className="mt-6">
            登録した本人確認の情報と、売上を受け取る銀行口座を、確認し、変更できます。
          </p>
          <ProducerStripeSection screen="settings" label="売上の受け取り" />
        </>
      ) : (
        <>
          <section className="mt-6">
            <p>
              売上を受け取るために、決済を扱う Stripe
              に、本人確認の情報と、売上を受け取る銀行口座を登録します。入力した情報は、Stripe
              に直接送られます。
            </p>
            <h2 className="mt-6 font-heading text-heading">
              登録の前に用意するもの
            </h2>
            <ul className="mt-2 list-disc pl-6">
              <li>写真付きの身分証明書</li>
              <li>
                スマートフォン(Stripe のログインで、SMS
                の確認コードを受け取ります)
              </li>
              <li>売上を受け取る銀行口座</li>
            </ul>
          </section>
          <ProducerStripeSection screen="onboarding" label="売上の受け取り" />
        </>
      )}
    </>
  );
}
