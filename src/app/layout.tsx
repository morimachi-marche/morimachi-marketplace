import type { Metadata } from "next";
import { notoSansJp, zenMaruGothic } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "準備中",
};

// すべてのページに共通のレイアウト。ページの上と下の枠は、画面のまとまりごとのレイアウトに置く(SCR-059)。
// 購入者の画面は (shop)/layout.tsx、会員の入口は (entry)/layout.tsx、生産者の画面は producer/layout.tsx、管理者の画面は admin/layout.tsx。
// パスワードの再設定(SCR-026、SCR-027)と2段階認証(SCR-025、SCR-028)は、会員と管理者が使うため、どのまとまりにも入れず、
// それぞれのレイアウトに、ページの下の枠だけを置く(管理者の画面と購入者の画面は分ける。AUTH-008)。
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ja"
      className={`${notoSansJp.variable} ${zenMaruGothic.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
