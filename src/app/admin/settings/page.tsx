import type { Metadata } from "next";
import { Suspense } from "react";

import { SettingRow } from "@/components/setting-row";
import { requireSignedInAdmin } from "@/lib/current-admin";
import { SECOND_FACTOR_METHODS_PATH } from "@/modules/account";

import { ADMIN_MEASURES_PAGE_PATH, ADMIN_STAFF_PATH } from "../admin-paths";
import { SHIPPING_RATES_ADMIN_PATH } from "../shipping-rates/state";

export const metadata: Metadata = {
  title: "基本設定",
  robots: { index: false, follow: false },
};

// 管理者の基本設定(Issue #483)。一度決めたら、あまり変えないものをまとめる。
// 運賃表の取り込み(SCR-050)、2段階認証(SCR-028)、措置のページの更新(SCR-056)、スタッフの管理(SCR-057)へ移る。
// 措置のページの更新と、スタッフの管理は、まだ中身がないため、名前に「(仮)」を付ける。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。
export default function AdminSettingsPage() {
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      {/* ログインの状態は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <AdminSettings />
      </Suspense>
    </main>
  );
}

async function AdminSettings() {
  await requireSignedInAdmin();
  return (
    <>
      <h1 className="font-heading text-title">基本設定</h1>
      <ul aria-label="基本設定の項目" className="mt-6 border-t border-border">
        <SettingRow
          href={SHIPPING_RATES_ADMIN_PATH}
          title="運賃表の取り込み"
          note="送料の計算に使う運賃表の確認と、まとめての置き換え"
        />
        <SettingRow
          href={SECOND_FACTOR_METHODS_PATH}
          title="2段階認証"
          note="ログインのときの確認に使う手段の追加と削除"
        />
        <SettingRow
          href={ADMIN_MEASURES_PAGE_PATH}
          title="措置のページの更新(仮)"
          note="法律に基づいて、行った措置と実施の状況を示すページの中身"
        />
        <SettingRow
          href={ADMIN_STAFF_PATH}
          title="スタッフの管理(仮)"
          note="スタッフの招待と、オーナーの引き継ぎ。オーナーだけが使えます"
        />
      </ul>
    </>
  );
}
