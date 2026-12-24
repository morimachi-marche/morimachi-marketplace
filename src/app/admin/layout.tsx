import { SiteFooter } from "@/components/site-footer";

// 管理者の画面のレイアウト。購入者のページの上の枠(「ログイン」とメニュー)は置かず、ページの下の枠だけを置く(AUTH-008)。規約とプライバシーポリシーは、どのページからも開ける(SCR-013〜SCR-015)。
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <>
      <div className="flex flex-1 flex-col">{children}</div>
      <SiteFooter audience="shop" />
    </>
  );
}
