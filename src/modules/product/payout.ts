// 商品の登録の画面に示す、森びとが受け取る額の見込み(FR-320)。1個を売ったときの額である。
// 森びとは、価格を決めるときに、手数料を引いた額を知りたい。お金を動かす計算ではなく、画面に示すだけの計算である。
// 実際の額は、注文ごとに、決済手数料は Stripe の記録(FR-064)で、アプリケーション手数料は注文に記録した率(FR-063)で決まる。
//
// - 決済手数料: 支払いの総額(価格と送料)にかかる(FR-288)。日本で発行されたカードの率と、その消費税で求める。
//   率は Stripe の料金のページ(https://stripe.com/jp/pricing。国内カードは1件あたり 3.6%)、消費税は Stripe のサポートのページ
//   「日本の事業者に対する Stripe 手数料の課税について」(Visa と Mastercard は 2026年4月1日から、ほかのブランドは前から対象)で確かめた。
//   Stripe の円未満の扱いは公開されていないため、四捨五入した見込みの額として示す。
// - アプリケーション手数料: 価格にかかり、送料にはかからない。円未満を切り捨てる(FR-063)。
//
// 価格を入れるたびに、画面(ブラウザー)で求めるため、このファイルは、サーバーだけのもの(データベースなど)を読み込まない。
// 画面のフォームは、このファイルを直接読み込む(モジュールの入口 index.ts は、サーバーだけが読み込むため)。

export const CARD_FEE_PERCENT = 3.6;
export const CONSUMPTION_TAX_PERCENT = 10;
// 消費税を足した決済手数料の率(3.96%)。利用規約(販売者向け)に示す。
export const CARD_FEE_WITH_TAX_PERCENT =
  Math.round(CARD_FEE_PERCENT * (100 + CONSUMPTION_TAX_PERCENT)) / 100;

export type PayoutEstimate = {
  price: number;
  // 全国一律の送料。送料無料と、送り先で変わる送料(地域別)のときは 0 にする。
  shippingFee: number;
  paymentFee: number;
  applicationFee: number;
  payout: number;
};

export function estimatePayout({
  price,
  shippingFee,
  applicationFeePercent,
}: {
  price: number;
  shippingFee: number;
  applicationFeePercent: number;
}): PayoutEstimate {
  const total = price + shippingFee;
  // 小数のかけ算の誤差が出ないよう、整数で求める(3.6% に消費税 10% を足すと、10000 分の 396)。
  const paymentFee = Math.round(
    (total *
      Math.round(CARD_FEE_PERCENT * 10) *
      (100 + CONSUMPTION_TAX_PERCENT)) /
      100000,
  );
  // アプリケーション手数料の率は、小数第2位まで持つ(producers.application_fee_percent は numeric(5, 2))。
  const applicationFee = Math.floor(
    (price * Math.round(applicationFeePercent * 100)) / 10000,
  );
  return {
    price,
    shippingFee,
    paymentFee,
    applicationFee,
    payout: total - paymentFee - applicationFee,
  };
}
