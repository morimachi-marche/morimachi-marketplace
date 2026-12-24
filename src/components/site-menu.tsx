"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";

// ページの上の枠の右側(Issue #433)。ログインしていない人には「ログイン / 新規登録」を出し、その右にメニューのボタンを置く。
// メニューは、押すと画面の右から板が出る。上から、自分に関わる項目(森びとの画面、注文履歴)、さがす項目、ログアウトの順に並べる。
// ログインしていない人のメニューは、さがす項目だけにする。置くのは、ページのある項目だけにする。
// 「カテゴリからさがす」「サービスをさがす」「特集」は、その中身を作る作業で、SEARCH_LINKS に足す
// (順は、カテゴリからさがす、商品をさがす、サービスをさがす、森びとをさがす、特集)。
//
// ログインしているかは、ページを作るときには確かめない(どのページも、求めのたびに作り直さないため。NFR-017)。
// ページが出たあとに、サーバーに聞く(/account/menu)。ページを移ったときと、メニューを開いたときにも聞き直すため、
// ログイン、ログアウト、退会のあとも、古い表示が残らない。聞けなかったときは、ログインしていない人と同じ表示にする。
//
// 「ログイン」の先は注文履歴(/account/orders)にする。ログインしていない人は、そこからログインのページへ移り、
// ログインの途中の人(2段階認証の確認が残っている人)は、2段階認証の確認へ移る(AUTH-013)。

// /account/menu が返す値。
export type AccountMenuState = { signedIn: boolean; producer: boolean };

// まだ聞いていない間は null。
type Account = AccountMenuState | null;

const GUEST: AccountMenuState = { signedIn: false, producer: false };

const SEARCH_LINKS = [
  { href: "/products", label: "商品をさがす" },
  { href: "/producers", label: "森びとをさがす" },
] as const;

const ITEM_CLASS =
  "flex min-h-12 w-full items-center border-b border-border px-4 text-left text-body text-text no-underline hover:bg-brand-surface";

const HEADER_LINK_CLASS =
  "flex min-h-11 items-center px-1 text-note font-bold text-brand no-underline hover:text-brand-dark";

export function SiteMenu({
  logoutAction,
}: {
  logoutAction: () => Promise<void>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [account, setAccount] = useState<Account>(null);
  // 聞くたびに番号を進め、前に聞いたときの答えが遅れて届いても、表示に使わない。
  const requestRef = useRef(0);

  const loadAccount = useCallback(async () => {
    const request = ++requestRef.current;
    let state = GUEST;
    try {
      const response = await fetch("/account/menu", { cache: "no-store" });
      if (response.ok) {
        const body: unknown = await response.json();
        if (isAccountMenuState(body)) {
          state = body;
        }
      }
    } catch {
      // 通信できなかったときは、ログインしていない人と同じ表示にする。
    }
    if (request === requestRef.current) {
      setAccount(state);
    }
  }, []);

  function openMenu() {
    setOpen(true);
    dialogRef.current?.showModal();
    void loadAccount();
  }

  function closeMenu() {
    dialogRef.current?.close();
  }

  async function logout() {
    // 先に閉じ、表示をログインしていない人のものにする。ログアウトのあとに移るトップページで、前の表示を残さない。
    closeMenu();
    requestRef.current += 1;
    setAccount(GUEST);
    await logoutAction();
  }

  return (
    <>
      {/* 今のパスは、求めのたびに変わる値のため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <LoadOnNavigation load={loadAccount} />
      </Suspense>
      {account && !account.signedIn ? (
        <p className="flex items-center text-note text-text-muted">
          <Link href="/account/orders" className={HEADER_LINK_CLASS}>
            ログイン
          </Link>
          <span aria-hidden="true">/</span>
          <Link href="/signup" className={HEADER_LINK_CLASS}>
            新規登録
          </Link>
        </p>
      ) : null}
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
        {/* スマートフォンの幅では、「ログイン / 新規登録」と並ぶため、文字を出さない */}
        <span className="hidden text-note tablet:inline">メニュー</span>
      </button>
      <dialog
        ref={dialogRef}
        aria-label="メニュー"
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
              <ul>
                {account?.producer ? (
                  <li>
                    <Link
                      href="/producer"
                      onClick={closeMenu}
                      className={ITEM_CLASS}
                    >
                      森びとの画面
                    </Link>
                  </li>
                ) : null}
                {account?.signedIn ? (
                  <li>
                    <Link
                      href="/account/orders"
                      onClick={closeMenu}
                      className={ITEM_CLASS}
                    >
                      注文履歴
                    </Link>
                  </li>
                ) : null}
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
                {account?.signedIn ? (
                  <li>
                    {/* 状態を変える操作のため、リンクではなく、Server Actions のフォームで送る(AUTH-002) */}
                    <form action={logout}>
                      <button type="submit" className={ITEM_CLASS}>
                        ログアウト
                      </button>
                    </form>
                  </li>
                ) : null}
              </ul>
            </nav>
          </div>
        ) : null}
      </dialog>
    </>
  );
}

// ページが出たあとと、ページを移ったあとに、ログインの状態を聞く。
function LoadOnNavigation({ load }: { load: () => Promise<void> }) {
  const pathname = usePathname();
  useEffect(() => {
    void load();
  }, [pathname, load]);
  return null;
}

function isAccountMenuState(value: unknown): value is AccountMenuState {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as AccountMenuState).signedIn === "boolean" &&
    typeof (value as AccountMenuState).producer === "boolean"
  );
}
