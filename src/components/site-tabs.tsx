import Link from "next/link";

// ページの上の枠のすぐ下に置くタブ。トップページ、商品の一覧、森びとの一覧にだけ置く(Issue #433、Issue #440)。
// タブは、今どの一覧を見ているかを示す。商品ページ、ログイン、アカウントの画面には置かない(写真と入力欄を、画面の上に出すため)。
// それらのページからは、メニューの「商品をさがす」「森びとをさがす」で一覧に移る。
// 配置は、見た目の案(Issue #371)のトップページのとおり。
const TABS = [
  { key: "home", href: "/", label: "ホーム" },
  { key: "products", href: "/products", label: "商品" },
  { key: "producers", href: "/producers", label: "森びと" },
] as const;

export type SiteTabKey = (typeof TABS)[number]["key"];

export function SiteTabs({ current }: { current: SiteTabKey }) {
  return (
    <nav
      aria-label="一覧の切り替え"
      className="mx-auto w-full max-w-content bg-white tablet:px-6 pc:px-8"
    >
      <ul className="grid grid-cols-3 border-b border-border">
        {TABS.map((tab) => (
          <li key={tab.key} className="flex">
            <Link
              href={tab.href}
              aria-current={tab.key === current ? "page" : undefined}
              className={
                "flex min-h-12 flex-1 items-center justify-center border-b-4 text-body no-underline pc:min-h-14 " +
                (tab.key === current
                  ? "border-brand-light font-bold text-brand"
                  : "border-transparent text-text-muted hover:text-text")
              }
            >
              {tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
