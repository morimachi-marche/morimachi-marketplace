import Link from "next/link";

import { TEXT_LINK_CLASS } from "@/components/text-link";

// 生産者の画面のあいだを移るリンクと、購入者の画面と2段階認証の手段へのリンク(画面遷移図の「生産者」)。
// 生産者の画面の最初の画面(注文の一覧。SCR-033)は「注文と仮押さえ」で作る。それまでは、入口(/producer)を最初の画面とする。
// 画面では、生産者を「森びと」と書く(用語集)。押す場所は、どのリンクも高さ 44px 以上にする(globals.css の「部品の決まり」)。
const LINKS = [
  { href: "/producer", label: "森びとの画面" },
  { href: "/producer/onboarding", label: "受け取りの登録" },
  { href: "/producer/settings", label: "受け取りの設定" },
  { href: "/producer/profile", label: "森びとの情報" },
  { href: "/producer/products/new", label: "商品を登録する" },
  { href: "/second-factor/methods", label: "2段階認証の手段" },
  { href: "/account/orders", label: "注文の履歴(購入者の画面)" },
] as const;

export type ProducerNavPath = (typeof LINKS)[number]["href"];

// current は、今のページのリンクである。リンクのないページ(商品を直す画面など)では null を渡す。
export function ProducerNav({ current }: { current: ProducerNavPath | null }) {
  return (
    <nav aria-label="森びとの画面" className="mt-4 flex flex-wrap gap-x-4">
      {LINKS.map((link) =>
        link.href === current ? (
          <span
            key={link.href}
            aria-current="page"
            className="inline-flex min-h-11 items-center font-bold"
          >
            {link.label}
          </span>
        ) : (
          <Link
            key={link.href}
            href={link.href}
            className={`inline-flex min-h-11 items-center ${TEXT_LINK_CLASS}`}
          >
            {link.label}
          </Link>
        ),
      )}
    </nav>
  );
}
