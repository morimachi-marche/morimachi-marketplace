import Link from "next/link";
import { Suspense } from "react";

import { submitAdminLogout } from "./actions";
import { AdminMenu } from "./admin-menu";
import { ADMIN_DASHBOARD_PATH } from "./admin-paths";

// 管理者の画面のページの上の枠(Issue #483)。左にロゴと「管理者の画面」の札、右にメニューのボタンを置く。
// メニューのボタンは、スマートフォンとタブレットの幅にだけ出す。パソコンの幅では、左にメニューを常に出す(admin-side-nav.tsx)。
// 購入者の画面の上の枠(検索の欄、「ログイン / 新規登録」)は置かない(AUTH-008、SCR-059)。
// ロゴは、管理者の画面の最初のページ(ダッシュボード)へ移る。ログインしていない人は、そこから管理者の入口へ移る。
export function AdminHeader() {
  return (
    <header className="border-b border-border bg-white">
      <div className="flex w-full items-center justify-between gap-x-4 px-4 py-2 tablet:px-6 pc:px-8">
        <Link
          href={ADMIN_DASHBOARD_PATH}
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
              管理者の画面
            </span>
          </span>
        </Link>
        {/* 今のパスは、求めのたびに変わる値のため、Suspense の中で読む(Next.js の Cache Components) */}
        <Suspense>
          <AdminMenu logoutAction={submitAdminLogout} />
        </Suspense>
      </div>
    </header>
  );
}
