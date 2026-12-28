"use client";

import { usePathname } from "next/navigation";
import { Suspense, useRef, useState } from "react";

import { AdminNavItems } from "./admin-nav-items";
import { adminMenuShownOn } from "./admin-paths";

// 管理者の画面の、上の枠のメニュー(Issue #483)。スマートフォンとタブレットの幅で、上の枠の右のボタンを押すと、
// 画面の右から板が出る(森びとの画面のメニューと同じ操作)。パソコンの幅では、左に常に出すメニュー(admin-side-nav.tsx)があるため、ボタンを出さない。
// ログインのページには出さない。usePathname を使うため、呼ぶ側で Suspense の中に置く。
export function AdminMenu({
  logoutAction,
}: {
  logoutAction: () => Promise<void>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const shown = adminMenuShownOn(usePathname());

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

  if (!shown) {
    return null;
  }

  return (
    <div className="pc:hidden">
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
        aria-label="管理者のメニュー"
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
              <p className="font-heading text-price">管理者のメニュー</p>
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
            <nav aria-label="管理者のメニューの項目">
              <Suspense>
                <AdminNavItems
                  variant="panel"
                  onNavigate={closeMenu}
                  logoutAction={logout}
                />
              </Suspense>
            </nav>
          </div>
        ) : null}
      </dialog>
    </div>
  );
}
