import type { Metadata } from "next";
import { Suspense } from "react";

import { SettingRow } from "@/components/setting-row";
import { requireSignedInAdmin } from "@/lib/current-admin";

import { HOME_CAROUSEL_PATH } from "../home-carousel/state";
import { HOME_SECTIONS_PATH } from "../home-sections/state";

export const metadata: Metadata = {
  title: "トップページの設定",
  robots: { index: false, follow: false },
};

// トップページの設定(Issue #483)。トップページに出すものを決める画面をまとめる。
// カルーセルの一覧(SCR-068)と、セクションの一覧(SCR-066)へ移る。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。
export default function AdminHomeSettingsPage() {
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      {/* ログインの状態は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <AdminHomeSettings />
      </Suspense>
    </main>
  );
}

async function AdminHomeSettings() {
  await requireSignedInAdmin();
  return (
    <>
      <h1 className="font-heading text-title">トップページの設定</h1>
      <ul
        aria-label="トップページの設定の項目"
        className="mt-6 border-t border-border"
      >
        <SettingRow
          href={HOME_CAROUSEL_PATH}
          title="カルーセル"
          note="トップページのいちばん上に出す、大きな画像"
        />
        <SettingRow
          href={HOME_SECTIONS_PATH}
          title="セクション"
          note="トップページに並べる、商品と森びとのまとまり"
        />
      </ul>
    </>
  );
}
