import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

// 会員の入口(ログイン、会員の登録、生産者の招待を受ける画面)のレイアウト。URL には (entry) は入らない(Next.js の Route Groups)。
// ページの上の枠に、検索の欄を置かない(SCR-059)。入力の途中で、ほかのページへ移らせないためである。
// ほかは、購入者の画面のレイアウト((shop)/layout.tsx)と同じである。
export default function EntryLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader />
      <div className="flex flex-1 flex-col">{children}</div>
      <SiteFooter audience="shop" />
    </>
  );
}
