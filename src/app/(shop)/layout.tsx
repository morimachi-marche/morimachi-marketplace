import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

// 購入者の画面と、会員の入口(ログイン、会員の登録)のレイアウト。URL には (shop) は入らない(Next.js の Route Groups)。
// ページの上の枠の「ログイン」から、どのページからもログインのページへ行ける(SCR-024)。
export default function ShopLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader />
      <div className="flex flex-1 flex-col">{children}</div>
      <SiteFooter audience="shop" />
    </>
  );
}
