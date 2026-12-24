import { submitLogout } from "@/app/(shop)/account/actions";

import { SiteLogo } from "./site-logo";
import { SiteMenu } from "./site-menu";

// ページの上の枠。左にロゴ、右に「ログイン / 新規登録」(ログインしていない人だけ)とメニューを置く。
// 案の検索の欄は、商品と森びとの検索を作る作業で、ここに足す。
// ここ(サーバー)では、ログインしているかを確かめない(すべてのページが求めのたびに作り直され、表示が遅くなるため。NFR-017)。
// ログインしているかで変わる表示は、ページが出たあとに確かめて出す(site-menu.tsx)。
export function SiteHeader() {
  return (
    <header className="border-b border-border bg-white">
      <div className="mx-auto flex w-full max-w-content items-center justify-between px-4 py-2 tablet:px-6 pc:px-8">
        <SiteLogo />
        <div className="flex items-center gap-2">
          {/* 画面のスクリプトが動かないときも、ログインに行けるようにする */}
          <noscript>
            <a href="/account/orders" className="text-note text-brand">
              ログイン
            </a>
          </noscript>
          <SiteMenu logoutAction={submitLogout} />
        </div>
      </div>
    </header>
  );
}
