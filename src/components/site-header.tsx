import { submitLogout } from "@/app/(shop)/account/actions";

import { SiteLogo } from "./site-logo";
import { SiteMenu } from "./site-menu";
import { SiteSearch } from "./site-search";

// ページの上の枠。左にロゴ、右に「ログイン / 新規登録」(ログインしていない人だけ)とメニューを置く。
// search を渡したとき(購入者の画面)は、ロゴの右に、検索の欄を置く(Issue #442)。スマートフォンの幅では、ロゴの段の下に置く。
// 検索の欄があるときは、パソコンの幅で、スクロールしても、枠を画面の上に残す(いつでも探せるようにするため)。
// スマートフォンとタブレットの幅では残さない(残すと、写真の見える範囲が減るため)。
// 会員の入口、生産者の画面には、検索の欄を置かない(入力や作業の途中で、ほかのページへ移らせないため)。
// ここ(サーバー)では、ログインしているかを確かめない(すべてのページが求めのたびに作り直され、表示が遅くなるため。NFR-017)。
// ログインしているかで変わる表示は、ページが出たあとに確かめて出す(site-menu.tsx)。
export function SiteHeader({ search = false }: { search?: boolean }) {
  return (
    <header
      className={
        "border-b border-border bg-white" +
        (search ? " pc:sticky pc:top-0 pc:z-10" : "")
      }
    >
      <div className="mx-auto flex w-full max-w-content flex-wrap items-center justify-between gap-x-4 px-4 py-2 tablet:flex-nowrap tablet:px-6 pc:px-8">
        <SiteLogo />
        {search ? (
          // スマートフォンの幅では、ロゴとメニューの段の下に、幅いっぱいで置く(order で、段を分ける)
          <div className="order-last w-full pt-1 pb-1 tablet:order-none tablet:w-auto tablet:max-w-search tablet:flex-1 tablet:p-0">
            <SiteSearch />
          </div>
        ) : null}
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
