import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

// 購入者の画面のレイアウト。URL には (shop) は入らない(Next.js の Route Groups)。
// ページの上の枠に、検索の欄を置く(SCR-059)。どのページからも、商品と森びとを探せるようにするためである。
// 会員の入口(ログイン、会員の登録、生産者の招待を受ける画面)は、検索の欄を置かないため、(entry)/layout.tsx に分けてある。
// ページの上の枠の「ログイン」から、どのページからもログインのページへ行ける(SCR-024)。
export default function ShopLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader search />
      <div className="flex flex-1 flex-col">{children}</div>
      <SiteFooter audience="shop" />
    </>
  );
}
