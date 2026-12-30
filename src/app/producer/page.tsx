import type { Metadata } from "next";
import { Suspense } from "react";

import { Notice } from "@/components/notice";
import { TextLink } from "@/components/text-link";
import { requireProducer } from "@/lib/current-producer";
import { getProducerPage, producerPageState } from "@/modules/producer";
import {
  listOwnHiddenProducts,
  listOwnNotedProducts,
  listOwnUnansweredReports,
} from "@/modules/product";

import { HiddenItemNotices } from "./hidden-item-notices";
import { PRODUCER_NOTICES_PATH, PRODUCER_PAYOUT_PATH } from "./producer-paths";
import { ProductNoteNotices } from "./product-note-notices";
import { ProductReportNotices } from "./product-report-notices";
import {
  PreparingStripeAccount,
  ProducerStripeSection,
} from "./stripe-section";

export const metadata: Metadata = {
  title: "お知らせ",
};

const path = PRODUCER_NOTICES_PATH;

const deadlineFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "long",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

// お知らせ(生産者の画面の入口)。生産者の画面の最初の画面(注文の一覧。SCR-033)ができるまでは、ここを最初の画面とする。
// 購入者の画面のメニューの「森びとの画面」(FR-148)と、Stripe の求めの知らせのメール(IF-083)のリンクは、ここを開く。
// 森町マルシェが公開停止にしている商品と森びとのページ(Issue #478)、森町マルシェから、気づいた点が届いている商品(Issue #466)、
// お客さんから届いた、まだ答えていない商品の報告(Issue #465)、Stripe からのお知らせを示す。
// 公開停止は、森びとの売上が止まるため、いちばん上に示す。報告は、答える期限があるため、その次に示す。
// お知らせのバナー(IF-012)は、登録を終えたあとの求めだけを表示し、登録を終える前は何も表示しない
// (Stripe の公式ページ「Notification banner」)。そのため、Stripe が情報を求めている生産者には、サイトが記録した状態(ENT-005)から、
// 売上の受け取りへ進む案内を示す。売上の受け取りに置く部品(登録と、アカウントの管理)は、どちらも今の求めを集める。
// 公開停止の商品とページがなく、答えていない報告と、届いている気づいた点がなく、Stripe の求めもなく、支払いの受け付けが有効なときは、お知らせがないことを示す(Issue #481)。
export default function ProducerHomePage({
  searchParams,
}: PageProps<"/producer">) {
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      {/* ログインの状態と生産者の役割は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components)。
          見出しも中に置き、生産者でない会員には、生産者の画面の見出しを示さない */}
      <Suspense>
        <ProducerHome searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ProducerHome({
  searchParams,
}: Pick<PageProps<"/producer">, "searchParams">) {
  const { accessToken, producer } = await requireProducer(path);
  const owner = { accessToken, producerId: producer.producerId };
  const [notedProducts, hiddenProducts, reports, page] = await Promise.all([
    listOwnNotedProducts(owner),
    listOwnHiddenProducts(owner),
    listOwnUnansweredReports(owner),
    getProducerPage(accessToken, producer.producerId),
  ]);
  const pageHidden = page !== null && producerPageState(page) === "hidden";
  const hasOtherNotices =
    notedProducts.length > 0 ||
    hiddenProducts.length > 0 ||
    reports.length > 0 ||
    pageHidden;
  const { result } = await searchParams;
  return (
    <>
      <h1 className="font-heading text-title">お知らせ</h1>
      {result === "report_answered" ? (
        <p
          role="status"
          className="mt-6 rounded-input border border-brand bg-brand-surface p-3"
        >
          報告に答えました。
        </p>
      ) : null}
      <HiddenItemNotices products={hiddenProducts} pageHidden={pageHidden} />
      <ProductReportNotices reports={reports} />
      <ProductNoteNotices products={notedProducts} />
      {producer.stripeAccountId === null ? (
        <PreparingStripeAccount />
      ) : (
        <>
          <StripeStatus
            requirementsDue={producer.requirementsDue}
            requirementsDeadline={producer.requirementsDeadline}
            paymentsEnabled={producer.paymentsEnabled}
            hasOtherNotices={hasOtherNotices}
          />
          <ProducerStripeSection screen="home" label="Stripe からのお知らせ" />
        </>
      )}
    </>
  );
}

// サイトが最後に Stripe から読み直した状態(ENT-005)を示す。
function StripeStatus({
  requirementsDue,
  requirementsDeadline,
  paymentsEnabled,
  hasOtherNotices,
}: {
  requirementsDue: boolean;
  requirementsDeadline: string | null;
  paymentsEnabled: boolean;
  // このページに、ほかのお知らせ(公開停止の商品とページ、答えていない報告、気づいた点が届いている商品)を示しているか。
  hasOtherNotices: boolean;
}) {
  if (!requirementsDue && paymentsEnabled) {
    return hasOtherNotices ? null : (
      <p className="mt-6">今、お知らせはありません。</p>
    );
  }
  return (
    <Notice kind="info" className="mt-6">
      {requirementsDue && (
        <>
          <p>
            決済を扱う Stripe
            が、売上の受け取りに必要な情報の提出を求めています。
          </p>
          {requirementsDeadline && (
            <p className="mt-2">
              提出の期限は、
              {deadlineFormat.format(new Date(requirementsDeadline))}
              (日本時間)です。
            </p>
          )}
        </>
      )}
      {!paymentsEnabled && (
        <p className={requirementsDue ? "mt-2" : undefined}>
          Stripe
          が支払いの受け付けを有効にするまで、あなたの商品は注文できません。
        </p>
      )}
      {/* 求めがないのに受け付けが無効なのは、提出した情報を Stripe が確認している間(数十秒から数分)か、
          Stripe が審査で受け付けを止めているときである。どちらかは見分けられないため、確認中とは言い切らない。
          画面は自動では更新しないため、読み込み直すことを案内する。 */}
      {!requirementsDue && !paymentsEnabled && (
        <p className="mt-2">
          情報を提出した直後は、Stripe
          の確認に数分かかることがあります。しばらくしてから、このページを読み込み直してください。
        </p>
      )}
      {requirementsDue && (
        <p className="mt-4">
          <TextLink href={PRODUCER_PAYOUT_PATH} className="font-bold">
            売上の受け取りへ進む
          </TextLink>
        </p>
      )}
    </Notice>
  );
}
