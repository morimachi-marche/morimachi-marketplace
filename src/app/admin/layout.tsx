import { Suspense } from "react";

import { SiteFooter } from "@/components/site-footer";

import { submitAdminLogout } from "./actions";
import { AdminHeader } from "./admin-header";
import { AdminSideNav } from "./admin-side-nav";

// 管理者の画面のレイアウト(Issue #483)。ページの上の枠は、管理者の画面のもの(ロゴ、「管理者の画面」の札、メニュー)にする。
// パソコンの幅では、メニューを左に常に出し、スマートフォンとタブレットの幅では、上の枠のボタンから開く(SCR-059)。
// 購入者のページの上の枠(「ログイン」とメニュー)は置かない(AUTH-008)。規約とプライバシーポリシーは、どのページからも開ける(SCR-013〜SCR-015)。
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <>
      <AdminHeader />
      <div className="flex flex-1">
        {/* 今のパスは、求めのたびに変わる値のため、Suspense の中で読む(Next.js の Cache Components) */}
        <Suspense>
          <AdminSideNav logoutAction={submitAdminLogout} />
        </Suspense>
        {/* パソコンの幅で、左にメニューがあるときは、ページの中身を、メニューのすぐ右に、左にそろえて置く(ページごとに、題名の位置が変わらないようにするため)。メニューのないログインのページは、中央のままにする */}
        <div className="flex min-w-0 flex-1 flex-col pc:[nav~&>*]:mx-0 pc:[nav~&>*]:px-8">
          {children}
        </div>
      </div>
      <SiteFooter audience="shop" />
    </>
  );
}
