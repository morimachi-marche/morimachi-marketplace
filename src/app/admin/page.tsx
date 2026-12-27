import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { requireSignedInAdmin } from "@/lib/current-admin";
import { SECOND_FACTOR_METHODS_PATH } from "@/modules/account";

import { HOME_CAROUSEL_PATH } from "./home-carousel/state";
import { HOME_SECTIONS_PATH } from "./home-sections/state";
import { AdminLogoutButton } from "./logout-button";
import { PRODUCERS_PATH } from "./producers/state";
import { ADMIN_PRODUCTS_PATH } from "./products/state";
import { SHIPPING_RATES_ADMIN_PATH } from "./shipping-rates/state";

export const metadata: Metadata = {
  title: "管理者の画面",
  robots: { index: false, follow: false },
};

// 管理者の画面の最初の画面(SCR-046)の枠。中身(まだ確かめていないもの)は、「管理者の機能の残り」で作る。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。ログインの途中の管理者は、2段階認証の確認へ、
// 会員とログインしていない人は、管理者の入口へ移す。
export default function AdminHomePage() {
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      <h1 className="font-heading text-title">管理者の画面</h1>
      {/* ログインの状態は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <AdminHome />
      </Suspense>
    </main>
  );
}

async function AdminHome() {
  await requireSignedInAdmin();
  return (
    <>
      {/* 生産者の一覧(SCR-047)へ移る(基本設計書の画面遷移の図) */}
      <Link href={PRODUCERS_PATH} className="mt-6 block underline">
        森びとの一覧
      </Link>
      {/* 商品(管理者)(SCR-049)へ移る。商品をさがし、公開停止にし、公開停止を解除する */}
      <Link href={ADMIN_PRODUCTS_PATH} className="mt-6 block underline">
        商品
      </Link>
      {/* トップページのカルーセル(Issue #448)へ移る */}
      <Link href={HOME_CAROUSEL_PATH} className="mt-6 block underline">
        トップページのカルーセル
      </Link>
      {/* トップページのセクション(Issue #436)へ移る */}
      <Link href={HOME_SECTIONS_PATH} className="mt-6 block underline">
        トップページのセクション
      </Link>
      {/* 運賃表の取り込み(SCR-050)へ移る(基本設計書の画面遷移の図) */}
      <Link href={SHIPPING_RATES_ADMIN_PATH} className="mt-6 block underline">
        運賃表の取り込み
      </Link>
      {/* 2段階認証の手段の追加と削除(SCR-028)へ移る(基本設計書の画面遷移の図) */}
      <Link href={SECOND_FACTOR_METHODS_PATH} className="mt-6 block underline">
        2段階認証の手段
      </Link>
      <AdminLogoutButton />
    </>
  );
}
