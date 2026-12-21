import type { Metadata } from "next";

import { Prose } from "@/components/prose";
import {
  CARD_FEE_PERCENT,
  CARD_FEE_WITH_TAX_PERCENT,
  CONSUMPTION_TAX_PERCENT,
} from "@/modules/product";

export const metadata: Metadata = {
  title: "利用規約(販売者向け)",
};

// 利用規約(販売者向け)(SCR-014)。生産者の招待を受ける画面(SCR-032)と、生産者の画面のページの下のリンクから開く(FR-002)。
// 法的な文書のため、名前は「森びと」ではなく「販売者」と書く(議事録_2026_1219)。
// 販売手数料の内訳は、商品の登録の画面(SCR-038)が指すため、先に書いた(FR-320)。そのほかの本文は、Issue #167 で書く。
export default function ProducerTermsPage() {
  return (
    <main className="mx-auto w-full max-w-prose flex-1 px-4 py-8">
      <h1 className="font-heading text-title">利用規約(販売者向け)</h1>
      <Prose className="mt-6">
        <h2>販売手数料</h2>
        <p>
          販売者は、注文の代金が確定したときに、次の2つを合わせた販売手数料を負担します。販売者が受け取る額は、購入者が支払った総額(商品の価格と送料)から、販売手数料を引いた額です。
        </p>
        <ul>
          <li>
            決済手数料:
            購入者が支払った総額(商品の価格と送料)に、決済サービスの料率をかけた額と、その消費税です。日本で発行されたカードの料率は
            {CARD_FEE_PERCENT}%で、消費税({CONSUMPTION_TAX_PERCENT}
            %)を足すと{CARD_FEE_WITH_TAX_PERCENT}
            %です(2026年12月現在)。実際の額は、注文ごとに、決済サービスの記録で決まります。
          </li>
          <li>
            アプリケーション手数料:
            森町マルシェが受け取る手数料です。商品の価格に、販売者ごとに定めた率をかけた額(1円未満は切り捨て)です。送料にはかかりません。
          </li>
        </ul>
        <p>そのほかの本文は、準備中です。</p>
      </Prose>
    </main>
  );
}
