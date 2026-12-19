import type { Metadata } from "next";

import { Prose } from "@/components/prose";

export const metadata: Metadata = {
  title: "利用規約(販売者向け)",
};

// 利用規約(販売者向け)(SCR-014)。生産者の招待を受ける画面(SCR-032)と、生産者の画面のページの下のリンクから開く(FR-002)。
// 法的な文書のため、名前は「森びと」ではなく「販売者」と書く(議事録_2026_1219)。
// 本文は、Issue #167 で書く。
export default function ProducerTermsPage() {
  return (
    <main className="mx-auto w-full max-w-prose flex-1 px-4 py-8">
      <h1 className="font-heading text-title">利用規約(販売者向け)</h1>
      <Prose className="mt-6">
        <p>本文は、準備中です。</p>
      </Prose>
    </main>
  );
}
