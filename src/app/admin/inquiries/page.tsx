import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPreparingPage } from "../preparing-page";

const title = "問い合わせ(仮)";

export const metadata: Metadata = {
  title,
  robots: { index: false, follow: false },
};

// 問い合わせの一覧(SCR-051)。中身は、この機能を作る作業で作る。それまでは、準備中であることを示す(Issue #483)。
export default function AdminInquiriesPage() {
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      {/* ログインの状態は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <AdminPreparingPage title={title} />
      </Suspense>
    </main>
  );
}
