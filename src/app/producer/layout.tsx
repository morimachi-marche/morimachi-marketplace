import { SiteFooter } from "@/components/site-footer";

import { ProducerHeader } from "./producer-header";

// 生産者の画面のレイアウト。ページの上の枠は、生産者の画面のもの(ロゴ、「森びとの画面」の札、メニュー)にし、
// ページの下の枠は、生産者の画面のリンクにする(SCR-059)。
export default function ProducerLayout({ children }: LayoutProps<"/producer">) {
  return (
    <>
      <ProducerHeader />
      <div className="flex flex-1 flex-col">{children}</div>
      <SiteFooter audience="producer" />
    </>
  );
}
