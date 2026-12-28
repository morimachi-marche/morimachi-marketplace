"use client";

import { usePathname } from "next/navigation";

import { AdminNavItems } from "./admin-nav-items";
import { adminMenuShownOn } from "./admin-paths";

// パソコンの幅で、左に常に出すメニュー(Issue #483)。管理者は、主にパソコンで作業するためである。
// スマートフォンとタブレットの幅では出さず、上の枠のボタンから開く(admin-menu.tsx)。ログインのページには出さない。
// usePathname を使うため、呼ぶ側で Suspense の中に置く。
export function AdminSideNav({
  logoutAction,
}: {
  logoutAction: () => Promise<void>;
}) {
  if (!adminMenuShownOn(usePathname())) {
    return null;
  }
  return (
    <nav
      aria-label="管理者のメニュー"
      className="hidden w-60 shrink-0 border-r border-border py-4 pc:block"
    >
      <AdminNavItems variant="side" logoutAction={logoutAction} />
    </nav>
  );
}
