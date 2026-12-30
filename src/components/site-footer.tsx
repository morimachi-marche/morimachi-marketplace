import Link from "next/link";

// ページの下の枠。買う人の画面と森びとの画面で、出すリンクを分ける(SCR-059)。
// 買う人の画面には、利用規約(購入者向け)だけを「利用規約」として置き、販売者向けの規約は置かない(購入者に関わらない約束のため)。
// 森びとの画面には、両方を置く(森びとも、会員として購入者向けの規約に同意している)。規約は法的な文書のため、「販売者」と書く(議事録_2026_1219)。
// 購入手続きには置かず、購入手続きの本文に、規約、プライバシーポリシー、措置のページへのリンクを置く。
// 決めたリンクのうち、まだページがないもの(森町マルシェについて、消費者保護のための取り組み(措置のページ)、問い合わせ)は、
// そのページを作る作業で、ここに足す。ページのないリンクは置かない。
const SHOP_LINKS = [
  { href: "/join", label: "出店について" },
  { href: "/shipping-rates", label: "送料について" },
  { href: "/terms", label: "利用規約" },
  { href: "/privacy", label: "プライバシーポリシー" },
] as const;

const PRODUCER_LINKS = [
  { href: "/terms", label: "利用規約" },
  { href: "/producer-terms", label: "利用規約(販売者向け)" },
  { href: "/privacy", label: "プライバシーポリシー" },
] as const;

export function SiteFooter({ audience }: { audience: "shop" | "producer" }) {
  const links = audience === "producer" ? PRODUCER_LINKS : SHOP_LINKS;
  return (
    <footer className="mt-12 border-t border-border bg-white">
      <div className="mx-auto flex w-full max-w-content flex-col gap-4 px-4 py-8 tablet:px-6 pc:px-8">
        <p className="font-heading text-price">森町マルシェ</p>
        <nav aria-label="このサイトについて">
          <ul className="grid grid-cols-2 gap-x-4 pc:grid-cols-4">
            {links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="flex min-h-11 items-center text-card text-text no-underline hover:underline"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <p className="text-note text-text-muted">© 森町マルシェ</p>
      </div>
    </footer>
  );
}
