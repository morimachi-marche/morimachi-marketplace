import Link from "next/link";

import { submitLogout } from "@/app/(shop)/account/actions";

import { SiteLogo } from "./site-logo";
import { SiteMenu } from "./site-menu";

// ページの上の枠。左にロゴ、右にアカウントの入口とメニューを置く(見た目の案(Issue #371)の並び)。
// 案の検索の欄は、商品と森びとの検索を作る作業で、ここに足す。
// アカウントの入口の先は注文の履歴で、ログインしていない人はそこからログインのページへ移る。
// 画面のスクリプトが動かないときも、ここからログインに行ける。
// ここではログインしているかを確かめない(すべてのページが求めのたびに作り直され、表示が遅くなるため。NFR-017)。
// ログインしているかで変わる項目は、メニューを開いたときに確かめて出す(site-menu.tsx)。
export function SiteHeader() {
  return (
    <header className="border-b border-border bg-white">
      <div className="mx-auto flex w-full max-w-content items-center justify-between px-4 py-2 tablet:px-6 pc:px-8">
        <SiteLogo />
        <div className="flex items-center gap-2">
          <Link
            href="/account/orders"
            className="flex min-h-11 min-w-11 items-center justify-center gap-1 text-text no-underline"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="shrink-0"
            >
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8" />
            </svg>
            <span className="text-note">アカウント</span>
          </Link>
          <SiteMenu logoutAction={submitLogout} />
        </div>
      </div>
    </header>
  );
}
