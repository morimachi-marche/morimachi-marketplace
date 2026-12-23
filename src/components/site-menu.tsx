"use client";

import Link from "next/link";
import { useRef, useState } from "react";

// ページの上の枠のメニュー(Issue #433)。ボタンを押すと、画面の右から板が出る。
// 上から、ログインの部分、さがす部分の順に並べる。置くのは、ページのある項目だけにする。
// 「カテゴリからさがす」「サービスをさがす」「森びとをさがす」「特集」は、その中身を作る作業で、ここに足す。
//
// ログインしているかは、メニューを開いたときに、サーバーに聞く(/account/menu)。ページを作るときには確かめない
// (どのページも、求めのたびに作り直さないため。NFR-017)。開くたびに聞き直すため、ログインやログアウトのあとも、古い表示が残らない。
// 聞いている間も、さがす部分は先に出す。聞けなかったときは、「アカウント」(注文の履歴。ログインしていない人は、
// そこからログインのページへ移る)だけを出す。

// /account/menu が返す値。
export type AccountMenuState = { signedIn: boolean; producer: boolean };

type Account = "loading" | "unknown" | AccountMenuState;

const SEARCH_LINKS = [{ href: "/products", label: "商品をさがす" }] as const;

const ITEM_CLASS =
  "flex min-h-12 w-full items-center border-b border-border px-4 text-left text-body text-text no-underline hover:bg-brand-surface";

export function SiteMenu({
  logoutAction,
}: {
  logoutAction: () => Promise<void>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [account, setAccount] = useState<Account>("loading");
  // 開くたびに番号を進め、前に開いたときの答えが遅れて届いても、表示に使わない。
  const requestRef = useRef(0);

  async function openMenu() {
    const request = ++requestRef.current;
    setAccount("loading");
    setOpen(true);
    dialogRef.current?.showModal();
    let state: Account = "unknown";
    try {
      const response = await fetch("/account/menu", { cache: "no-store" });
      if (response.ok) {
        const body: unknown = await response.json();
        if (isAccountMenuState(body)) {
          state = body;
        }
      }
    } catch {
      // 通信できなかったときは、「アカウント」だけを出す。
    }
    if (request === requestRef.current) {
      setAccount(state);
    }
  }

  function closeMenu() {
    dialogRef.current?.close();
  }

  return (
    <>
      <button
        type="button"
        onClick={openMenu}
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
        <span className="text-note">メニュー</span>
      </button>
      <dialog
        ref={dialogRef}
        aria-label="メニュー"
        onClose={() => {
          requestRef.current += 1;
          setOpen(false);
        }}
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
              <p className="font-heading text-price">メニュー</p>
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
            <nav aria-label="メニューの項目">
              <AccountItems
                account={account}
                logoutAction={logoutAction}
                onMove={closeMenu}
              />
              <div className="mt-6 border-t border-border">
                <ul>
                  {SEARCH_LINKS.map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        onClick={closeMenu}
                        className={ITEM_CLASS}
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </nav>
          </div>
        ) : null}
      </dialog>
    </>
  );
}

function AccountItems({
  account,
  logoutAction,
  onMove,
}: {
  account: Account;
  logoutAction: () => Promise<void>;
  onMove: () => void;
}) {
  if (account === "loading") {
    // 項目が2つ出る高さを取っておき、答えが届いたときに、下の項目が大きく動かないようにする。
    return (
      <p
        role="status"
        className="flex min-h-24 items-center px-4 text-note text-text-muted"
      >
        ログインの状態を確かめています
      </p>
    );
  }
  const links =
    account === "unknown"
      ? [{ href: "/account/orders", label: "アカウント" }]
      : account.signedIn
        ? [
            { href: "/account/orders", label: "注文の履歴" },
            { href: "/account/addresses", label: "送り先の住所" },
            ...(account.producer
              ? [{ href: "/producer", label: "森びとの画面" }]
              : []),
          ]
        : [
            { href: "/login", label: "ログイン" },
            { href: "/signup", label: "新規登録" },
          ];
  return (
    <ul>
      {links.map((link) => (
        <li key={link.href}>
          <Link href={link.href} onClick={onMove} className={ITEM_CLASS}>
            {link.label}
          </Link>
        </li>
      ))}
      {account !== "unknown" && account.signedIn ? (
        <li>
          {/* 状態を変える操作のため、リンクではなく、Server Actions のフォームで送る(AUTH-002) */}
          <form
            action={async () => {
              // 先に閉じる。ログアウトのあとに移るトップページで、開いたままにしない。
              onMove();
              await logoutAction();
            }}
          >
            <button type="submit" className={ITEM_CLASS}>
              ログアウト
            </button>
          </form>
        </li>
      ) : null}
    </ul>
  );
}

function isAccountMenuState(value: unknown): value is AccountMenuState {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as AccountMenuState).signedIn === "boolean" &&
    typeof (value as AccountMenuState).producer === "boolean"
  );
}
