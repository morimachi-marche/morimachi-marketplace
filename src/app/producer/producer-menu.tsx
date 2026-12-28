"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useRef, useState } from "react";

import {
  PRODUCER_MENU_ITEMS,
  producerMenuKeyOf,
  producerMenuLabel,
} from "./producer-paths";

// 森びとの画面のメニュー(Issue #481)。ページの上の枠の右のボタンを押すと、画面の右から板が出る(購入者の画面のメニューと同じ操作)。
// 上から、森びとの仕事の項目(お知らせ、注文一覧、商品管理、売上と入金、基本設定)を並べ、間を空けて、
// 「購入者の画面へ」と「ログアウト」を置く。購入者の画面のさがす項目は出さない(作業の途中で、買い物の画面へ移らせないため)。
// 今いる画面の項目は、色と太字で示す(aria-current)。

const ITEM_CLASS =
  "flex min-h-12 w-full items-center border-b border-border px-4 text-left text-body no-underline hover:bg-brand-surface";

export function ProducerMenu({
  logoutAction,
}: {
  logoutAction: () => Promise<void>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  function openMenu() {
    setOpen(true);
    dialogRef.current?.showModal();
  }

  function closeMenu() {
    dialogRef.current?.close();
  }

  async function logout() {
    closeMenu();
    await logoutAction();
  }

  return (
    <>
      <button
        type="button"
        onClick={openMenu}
        aria-label="メニュー"
        aria-haspopup="dialog"
        aria-expanded={open}
        className="flex min-h-11 min-w-11 items-center justify-center gap-1 text-text"
      >
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="shrink-0"
        >
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
        {/* スマートフォンの幅では、ロゴと札の横が狭いため、文字を出さない */}
        <span className="hidden text-note tablet:inline">メニュー</span>
      </button>
      <dialog
        ref={dialogRef}
        aria-label="森びとのメニュー"
        onClose={() => setOpen(false)}
        onClick={(event) => {
          // 板の外(うしろの暗い所)を押したら閉じる。
          if (event.target === event.currentTarget) {
            closeMenu();
          }
        }}
        className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-80 max-w-[85vw] overflow-y-auto bg-white p-0 text-text shadow-float backdrop:bg-text/40"
      >
        {/* 閉じている間は、中身を作らない(見えない項目を、ページの中に残さない) */}
        {open ? (
          <div className="flex min-h-full flex-col">
            <div className="flex items-center justify-between border-b border-border py-2 pr-2 pl-4">
              <p className="font-heading text-price">森びとのメニュー</p>
              <button
                type="button"
                onClick={closeMenu}
                className="flex min-h-11 min-w-11 items-center justify-center gap-1 text-text"
              >
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="shrink-0"
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
                <span className="text-note">閉じる</span>
              </button>
            </div>
            <nav aria-label="森びとのメニューの項目">
              {/* 今のパスは、求めのたびに変わる値のため、Suspense の中で読む(Next.js の Cache Components) */}
              <Suspense>
                <MenuItems onNavigate={closeMenu} />
              </Suspense>
              <ul className="mt-6 border-t border-border">
                <li>
                  <Link
                    href="/"
                    onClick={closeMenu}
                    className={`${ITEM_CLASS} text-text`}
                  >
                    購入者の画面へ
                  </Link>
                </li>
                <li>
                  {/* 状態を変える操作のため、リンクではなく、Server Actions のフォームで送る(AUTH-002) */}
                  <form action={logout}>
                    <button type="submit" className={`${ITEM_CLASS} text-text`}>
                      ログアウト
                    </button>
                  </form>
                </li>
              </ul>
            </nav>
          </div>
        ) : null}
      </dialog>
    </>
  );
}

function MenuItems({ onNavigate }: { onNavigate: () => void }) {
  const current = producerMenuKeyOf(usePathname());
  return (
    <ul>
      {PRODUCER_MENU_ITEMS.map((item) => (
        <li key={item.key}>
          <Link
            href={item.href}
            onClick={onNavigate}
            aria-current={item.key === current ? "page" : undefined}
            className={
              ITEM_CLASS +
              (item.key === current
                ? " bg-brand-surface font-bold text-brand"
                : " text-text")
            }
          >
            {producerMenuLabel(item)}
          </Link>
        </li>
      ))}
    </ul>
  );
}
