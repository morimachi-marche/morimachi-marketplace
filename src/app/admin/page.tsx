import type { Metadata } from "next";
import { Suspense } from "react";

import {
  countOpenShopApplications,
  countPageFixReportedProducers,
  countPaymentsStoppedProducers,
} from "@/modules/producer";
import {
  countFixReportedProducts,
  countProductChecks,
  countReportedProducts,
} from "@/modules/product";

import { adminAccessToken } from "./access-token";
import { DashboardTodoList } from "./dashboard-view";
import {
  PAGE_FIX_REPORTED_PRODUCERS_PATH,
  PAYMENTS_STOPPED_PRODUCERS_PATH,
  SHOP_APPLICATIONS_PATH,
} from "./producers/state";
import {
  ADMIN_EDITED_PRODUCTS_PATH,
  ADMIN_FIX_REPORTED_PRODUCTS_PATH,
  ADMIN_REPORTED_PRODUCTS_PATH,
  ADMIN_UNCHECKED_PRODUCTS_PATH,
} from "./products/state";

export const metadata: Metadata = {
  title: "ダッシュボード",
  robots: { index: false, follow: false },
};

// ダッシュボード(管理者の画面の最初の画面。SCR-046)。管理者が対応するものを、種類ごとの件数で示す(FR-116、FR-136)。
// 件数の行は、それぞれの機能を作る作業で足す。0件の種類も示し、対応するものが1件もないときは、ないことを示す。
// 今ある行は、出店の申し込みで、まだ対応していないもの(Issue #434)、Stripe が支払いの受け付けを止めている森びと(Issue #484)、お客さんからの報告で、対応が要る商品(Issue #465)、
// 新しく公開した商品のうち、まだ確認していないものと、
// 気づいた点を伝えたあとに森びとが編集した商品(Issue #466)、公開停止の修正の報告があった商品と、森びとのページ(Issue #478)。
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
  const accessToken = await adminAccessToken();
  const [
    openShopApplications,
    paymentsStopped,
    reportedProducts,
    productChecks,
    fixReportedProducts,
    fixReportedPages,
  ] = await Promise.all([
    countOpenShopApplications(accessToken),
    countPaymentsStoppedProducers(accessToken),
    countReportedProducts(accessToken),
    countProductChecks(accessToken),
    countFixReportedProducts(accessToken),
    countPageFixReportedProducers(accessToken),
  ]);
  return (
    <>
      <h1 className="font-heading text-title">ダッシュボード</h1>
      <DashboardTodoList
        items={[
          {
            key: "openShopApplications",
            label: "出店の申し込みで、まだ対応していないもの",
            where: "森びと管理",
            count: openShopApplications,
            href: SHOP_APPLICATIONS_PATH,
          },
          {
            key: "paymentsStopped",
            label: "Stripe が支払いの受け付けを止めている森びと",
            where: "森びと管理",
            count: paymentsStopped,
            href: PAYMENTS_STOPPED_PRODUCERS_PATH,
          },
          {
            key: "reportedProducts",
            label: "お客さんからの報告で、対応が要る商品",
            where: "商品管理",
            count: reportedProducts,
            href: ADMIN_REPORTED_PRODUCTS_PATH,
          },
          {
            key: "uncheckedProducts",
            label: "新しく公開した商品(まだ確認していないもの)",
            where: "商品管理",
            count: productChecks.unchecked,
            href: ADMIN_UNCHECKED_PRODUCTS_PATH,
          },
          {
            key: "notedProductsEdited",
            label: "気づいた点を伝えたあとに、森びとが編集した商品",
            where: "商品管理",
            count: productChecks.notesEdited,
            href: ADMIN_EDITED_PRODUCTS_PATH,
          },
          {
            key: "fixReportedProducts",
            label: "公開停止の修正の報告があった商品",
            where: "商品管理",
            count: fixReportedProducts,
            href: ADMIN_FIX_REPORTED_PRODUCTS_PATH,
          },
          {
            key: "fixReportedPages",
            label: "公開停止の修正の報告があった森びとのページ",
            where: "森びと管理",
            count: fixReportedPages,
            href: PAGE_FIX_REPORTED_PRODUCERS_PATH,
          },
        ]}
      />
    </>
  );
}
