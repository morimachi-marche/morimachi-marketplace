"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  ADMIN_MENU_SETTING_ITEMS,
  ADMIN_MENU_WORK_ITEMS,
  type AdminMenuItem,
  adminMenuKeyOf,
  adminMenuLabel,
} from "./admin-paths";

// 管理者のメニューの項目(Issue #483)。パソコンの幅で左に常に出すメニュー(side)と、上の枠のボタンから開く板(panel)で、同じ項目を使う。
// 上から、毎日の仕事の項目、間を空けて設定の項目、さらに間を空けて「サイトを見る」と「ログアウト」を置く。
// 森びとの画面と購入者の画面へ切り替える項目は置かない。管理者のアカウントは、会員とは別のアカウントである(AUTH-008)。
// 今いる画面の項目は、色と太字で示す(aria-current)。usePathname を使うため、呼ぶ側で Suspense の中に置く。

const ITEM_CLASS = {
  side: "flex min-h-11 w-full items-center px-8 text-left text-body no-underline hover:bg-brand-surface",
  panel:
    "flex min-h-12 w-full items-center border-b border-border px-4 text-left text-body no-underline hover:bg-brand-surface",
} as const;

const GROUP_CLASS = {
  side: "mt-4 border-t border-border pt-4",
  panel: "mt-6 border-t border-border",
} as const;

export function AdminNavItems({
  variant,
  onNavigate,
  logoutAction,
}: {
  variant: "side" | "panel";
  onNavigate?: () => void;
  logoutAction: () => Promise<void>;
}) {
  const current = adminMenuKeyOf(usePathname());
  const itemClass = ITEM_CLASS[variant];

  function item(menuItem: AdminMenuItem) {
    return (
      <li key={menuItem.key}>
        <Link
          href={menuItem.href}
          onClick={onNavigate}
          aria-current={menuItem.key === current ? "page" : undefined}
          className={
            itemClass +
            (menuItem.key === current
              ? " bg-brand-surface font-bold text-brand"
              : " text-text")
          }
        >
          {adminMenuLabel(menuItem)}
        </Link>
      </li>
    );
  }

  return (
    <>
      <ul>{ADMIN_MENU_WORK_ITEMS.map(item)}</ul>
      <ul className={GROUP_CLASS[variant]}>
        {ADMIN_MENU_SETTING_ITEMS.map(item)}
      </ul>
      <ul className={GROUP_CLASS[variant]}>
        <li>
          {/* お客さんに見えているサイトを確かめる。管理者の画面を残すため、新しいタブで開く */}
          <a
            href="/"
            target="_blank"
            rel="noopener"
            onClick={onNavigate}
            className={`${itemClass} gap-1.5 text-text`}
          >
            サイトを見る
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              role="img"
              aria-label="新しいタブで開く"
              className="shrink-0 text-text-muted"
            >
              <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
            </svg>
          </a>
        </li>
        <li>
          {/* 状態を変える操作のため、リンクではなく、Server Actions のフォームで送る(AUTH-002) */}
          <form action={logoutAction}>
            <button type="submit" className={`${itemClass} text-text`}>
              ログアウト
            </button>
          </form>
        </li>
      </ul>
    </>
  );
}
