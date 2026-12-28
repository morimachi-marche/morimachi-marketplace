import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { requireProducer } from "@/lib/current-producer";

import { PAYOUT_STATE_LABEL, payoutStateOf } from "../payout-state";
import {
  PRODUCER_PAYOUT_PATH,
  PRODUCER_PROFILE_PATH,
  PRODUCER_SETTINGS_PATH,
} from "../producer-paths";

export const metadata: Metadata = {
  title: "基本設定",
};

// 基本設定(Issue #481)。一度決めたら、あまり変えないものをまとめる。
// 森びとの情報(SCR-039)、売上の受け取り(SCR-040、SCR-041)、2段階認証(SCR-028)へ移る。
// 売上の受け取りには、今の状態を示す(payout-state.ts)。
export default function ProducerSettingsPage() {
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      {/* ログインの状態と生産者の役割は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components)。
          見出しも中に置き、生産者でない会員には、生産者の画面の見出しを示さない */}
      <Suspense>
        <ProducerSettings />
      </Suspense>
    </main>
  );
}

async function ProducerSettings() {
  const { producer } = await requireProducer(PRODUCER_SETTINGS_PATH);
  return (
    <>
      <h1 className="font-heading text-title">基本設定</h1>
      <ul aria-label="基本設定の項目" className="mt-6 border-t border-border">
        <SettingRow
          href={PRODUCER_PROFILE_PATH}
          title="森びとの情報"
          note="プロフィール、店の情報と SNS、特定商取引法に基づく表記、発送元"
        />
        <SettingRow
          href={PRODUCER_PAYOUT_PATH}
          title="売上の受け取り"
          note="本人確認の情報と、売上を受け取る銀行口座"
          status={PAYOUT_STATE_LABEL[payoutStateOf(producer)]}
        />
        <SettingRow
          href="/second-factor/methods"
          title="2段階認証"
          note="ログインのときの確認に使う手段の追加と削除"
        />
      </ul>
    </>
  );
}

function SettingRow({
  href,
  title,
  note,
  status,
}: {
  href: string;
  title: string;
  note: string;
  status?: string;
}) {
  return (
    <li className="border-b border-border">
      <Link
        href={href}
        className="flex min-h-11 items-center justify-between gap-3 py-4 text-text no-underline hover:bg-brand-surface"
      >
        <span className="min-w-0">
          <span className="block font-bold">{title}</span>
          <span className="block text-note text-text-muted">{note}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {status ? (
            <span className="rounded-full bg-surface-muted px-3 py-0.5 text-note">
              {status}
            </span>
          ) : null}
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="text-text-muted"
          >
            <path d="M9 6l6 6-6 6" />
          </svg>
        </span>
      </Link>
    </li>
  );
}
