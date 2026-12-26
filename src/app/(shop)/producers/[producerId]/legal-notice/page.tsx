import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";

import { formatAddress } from "@/lib/japanese-address";
import { getPublicProducerProfile, type LegalNotice } from "@/modules/producer";

import { SHIPPING_RATES_PATH } from "../../../shipping-rates/paths";
import { producerPagePath } from "../paths";
import { BackLink, TextLink } from "@/components/text-link";

export const metadata: Metadata = {
  title: "特定商取引法に基づく表記",
};

// 特定商取引法に基づく表記(生産者ごと)(SCR-011)。だれでも開ける。生産者が登録した表記(FR-012)と、
// サイトで共通の項目を示す(FR-013)。役割が外れた生産者と、記録にない生産者は、見つからないと示す(FR-163)。
// 役割が外れた生産者の表記を注文の画面から開くこと(FR-164、FR-166)は、「注文と仮押さえ」で作る。
// 法的な表記のため、画面の言葉は「森びと」ではなく「販売者」にする(議事録_2026_1219)。
export default function LegalNoticePage({
  params,
}: PageProps<"/producers/[producerId]/legal-notice">) {
  return (
    <main className="mx-auto w-full max-w-prose flex-1 px-4 py-8">
      <h1 className="font-heading text-title">特定商取引法に基づく表記</h1>
      {/* 生産者の情報は、求めのたびに読むため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <Notice params={params} />
      </Suspense>
    </main>
  );
}

async function Notice({
  params,
}: Pick<PageProps<"/producers/[producerId]/legal-notice">, "params">) {
  const { producerId } = await params;
  const profile = await getPublicProducerProfile(producerId);
  if (!profile) {
    notFound();
  }
  return (
    <>
      <p className="mt-4">
        <BackLink href={producerPagePath(profile.producerId)}>
          {profile.displayName ?? "販売者のページ"}に戻る
        </BackLink>
      </p>
      <section aria-labelledby="seller-heading" className="mt-8">
        <h2 id="seller-heading" className="font-heading text-heading">
          販売事業者
        </h2>
        {profile.legalNotice ? (
          <SellerList notice={profile.legalNotice} />
        ) : (
          <p className="mt-4">
            この販売者は、まだ表記を登録していません。表記を登録するまで、商品は出品されません。
          </p>
        )}
      </section>
      <section aria-labelledby="terms-heading" className="mt-10">
        <h2 id="terms-heading" className="font-heading text-heading">
          販売の条件
        </h2>
        <dl className="mt-4 space-y-4">
          {SITE_TERMS.map(([label, value]) => (
            <div key={label}>
              <dt className="text-note text-text-muted">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}

function SellerList({ notice }: { notice: LegalNotice }) {
  const rows: [string, string][] = [
    ["販売事業者の氏名(名称)", notice.sellerName],
    ...(notice.representativeName
      ? ([
          ["代表者または通信販売の業務の責任者", notice.representativeName],
        ] as [string, string][])
      : []),
    ["住所", formatAddress(notice)],
    ["電話番号", notice.phone],
  ];
  return (
    <dl className="mt-4 space-y-4">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt className="text-note text-text-muted">{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

// サイトで共通の項目(FR-013)。支払い方法は FR-044、支払いの時期は FR-047、FR-054、引渡時期は FR-281、送料は FR-024、FR-287、運賃表は FR-030。
const SITE_TERMS: [string, ReactNode][] = [
  ["販売価格", "商品ページに、消費税を含む価格で示します。"],
  [
    "送料",
    <>
      商品ページに、金額で示します。商品ごとに、送料無料、全国一律、発送元とお届け先の都道府県で決まる額のどれかです。発送元とお届け先の都道府県で決まる額は、
      <TextLink href={SHIPPING_RATES_PATH}>運賃表</TextLink>
      のとおりです。
    </>,
  ],
  [
    "支払いの方法",
    "カード(Visa、Mastercard、American Express)、Apple Pay、Google Pay",
  ],
  [
    "支払いの時期",
    "注文のときに、代金の分をカードの利用枠で押さえ、販売者が商品を発送する前に、代金が確定します。",
  ],
  ["引渡時期", "商品ごとに、商品ページに示します。"],
  [
    "返品と取り消し",
    "お客様の都合による返品を受け付けるかは、商品ページに示します。返品の申し出は、注文の画面に示す期限までに行ってください(期限は、発送のお知らせの翌日から14日目です。お知らせが遅れたときは、代金の確定の48時間後から数えます)。返金の額は、お支払いの額から、送料(送料が無料のご注文では返品の手数料)と販売手数料を引いた額です。返品の手数料の額は、商品ごとに決まり、購入手続きの最後の画面に示します。送り返す送料は、お客様のご負担です。発送の前の取り消しは、注文の画面のメッセージで、販売者にご連絡ください。店で受け取る商品のキャンセル料は、商品ページに示します。",
  ],
];
