import type { Metadata } from "next";
import { Suspense } from "react";

import { BackLink } from "@/components/text-link";

import { ADMIN_SETTINGS_PATH } from "../../admin-paths";
import { AdminPreparingPage } from "../../preparing-page";

const title = "措置のページの更新(仮)";

export const metadata: Metadata = {
  title,
  robots: { index: false, follow: false },
};

// 措置のページの更新(SCR-056)。中身は、この機能を作る作業で作る。それまでは、準備中であることを示す(Issue #483)。
export default function AdminMeasuresPagePage() {
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      {/* ログインの状態は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <AdminPreparingPage title={title} />
      </Suspense>
      <p className="mt-6">
        <BackLink href={ADMIN_SETTINGS_PATH}>基本設定に戻る</BackLink>
      </p>
    </main>
  );
}
