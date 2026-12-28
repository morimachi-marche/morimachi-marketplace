import type { Metadata } from "next";
import { Suspense } from "react";

import { requireSignedInAdmin } from "@/lib/current-admin";

export const metadata: Metadata = {
  title: "ダッシュボード",
  robots: { index: false, follow: false },
};

// ダッシュボード(管理者の画面の最初の画面。SCR-046)。管理者が対応するものを、種類ごとの件数で示す(FR-116、FR-136)。
// 件数の行は、それぞれの機能を作る作業で足す。行が1つもない間と、対応するものがないときは、ないことを示す(Issue #483)。
// ほかの画面へは、メニューから移る(admin-nav-items.tsx)。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。ログインの途中の管理者は、2段階認証の確認へ、
// 会員とログインしていない人は、管理者の入口へ移す。
export default function AdminDashboardPage() {
  return (
    <main className="mx-auto w-full max-w-form-wide flex-1 px-4 py-8">
      {/* ログインの状態は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components)。
          見出しも中に置き、管理者でない人には、管理者の画面の見出しを示さない */}
      <Suspense>
        <AdminDashboard />
      </Suspense>
    </main>
  );
}

async function AdminDashboard() {
  await requireSignedInAdmin();
  return (
    <>
      <h1 className="font-heading text-title">ダッシュボード</h1>
      <section aria-labelledby="todo-heading" className="mt-8">
        <h2 id="todo-heading" className="font-heading text-heading">
          対応が必要なもの
        </h2>
        <p className="mt-4">今、対応が必要なものはありません。</p>
      </section>
    </>
  );
}
