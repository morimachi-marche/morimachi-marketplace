import Link from "next/link";

import { submitLogout } from "@/app/(shop)/account/actions";

import { ProducerMenu } from "./producer-menu";
import { PRODUCER_NOTICES_PATH } from "./producer-paths";

// 森びとの画面のページの上の枠(Issue #481)。左にロゴと「森びとの画面」の札、右にメニューのボタンを置く。
// 購入者の画面の上の枠(src/components/site-header.tsx)とは分ける。森びとは販売者であり、購入者の画面のメニュー(さがす項目)と
// 「ログイン / 新規登録」は出さない。購入者の画面へは、メニューの「購入者の画面へ」で切り替える。
// ロゴは、森びとの画面の最初のページ(お知らせ)へ移る。
export function ProducerHeader() {
  return (
    <header className="border-b border-border bg-white">
      <div className="mx-auto flex w-full max-w-content items-center justify-between gap-x-4 px-4 py-2 tablet:px-6 pc:px-8">
        <Link
          href={PRODUCER_NOTICES_PATH}
          className="flex min-h-11 items-center gap-2 text-text no-underline"
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="shrink-0 text-brand-light"
          >
            <path d="M12 22V11" />
            <path d="M12 14c-5 0-8-3.5-8-9 5 0 8 3.5 8 9z" />
            <path d="M12 11c0-4.5 2.7-7 8-7 0 4.5-2.7 7-8 7z" />
          </svg>
          {/* スマートフォンの幅では、札をサイトの名前の下に置く */}
          <span className="flex flex-col tablet:flex-row tablet:items-center tablet:gap-3">
            <span className="font-heading text-heading leading-tight">
              森町マルシェ
            </span>
            <span className="mt-0.5 w-fit rounded-full bg-brand px-2 py-0.5 text-note leading-tight font-bold text-white tablet:mt-0">
              森びとの画面
            </span>
          </span>
        </Link>
        <ProducerMenu logoutAction={submitLogout} />
      </div>
    </header>
  );
}
