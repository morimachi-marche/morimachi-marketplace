import { Notice } from "@/components/notice";
import { isPaymentsStopped, type ProducerDetail } from "@/modules/producer";

const dateTimeFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  dateStyle: "medium",
  timeStyle: "short",
});

function formatDateTime(value: string): string {
  return dateTimeFormat.format(new Date(value));
}

// 生産者の詳細(SCR-048)の、登録の情報(FR-196)。Stripe のアカウントの状態は、サイトが最後に Stripe から読み直したもの(ENT-005)である。
// Stripe が支払いの受け付けを止めている生産者では、止まっていることと、情報を出す期限(あるとき)を、最初に示す(Issue #484。FR-136)。
// 役割が外れた生産者には、示さない(商品は、役割が外れたことで、すでに買えないため)。
export function RegistrationSection({
  producer,
}: {
  producer: ProducerDetail;
}) {
  const { stripe } = producer;
  const stopped = isPaymentsStopped({
    paymentsStoppedAt: stripe.paymentsStoppedAt,
    removedAt: producer.removedAt,
  });
  const rows: [string, string][] = [
    ["メールアドレス", producer.email ?? "なし(退会した会員)"],
    [
      "利用規約(販売者向け)に同意した日時",
      formatDateTime(producer.termsAgreedAt),
    ],
    ["役割が付いた日時", formatDateTime(producer.roleGrantedAt)],
    [
      "役割が外れた日時",
      producer.removedAt ? formatDateTime(producer.removedAt) : "外れていない",
    ],
    ["Stripe のアカウントの ID", stripe.accountId ?? "まだない"],
    [
      "支払いの受け付け",
      stripe.paymentsEnabled
        ? "有効"
        : stripe.paymentsStoppedAt
          ? `無効(Stripe が止めた日時: ${formatDateTime(stripe.paymentsStoppedAt)})`
          : "無効",
    ],
    [
      "Stripe が求めている情報",
      stripe.requirementsDue
        ? stripe.requirementsDeadline
          ? `あり(期限: ${formatDateTime(stripe.requirementsDeadline)})`
          : "あり"
        : "なし",
    ],
    ["入金", stripe.payoutsEnabled ? "有効" : "無効"],
    [
      "Stripe から最後に読み直した日時",
      stripe.checkedAt ? formatDateTime(stripe.checkedAt) : "まだない",
    ],
  ];

  return (
    <section aria-labelledby="registration-heading" className="mt-8">
      <h2 id="registration-heading" className="font-heading text-heading">
        登録の情報
      </h2>
      {stopped && stripe.paymentsStoppedAt && (
        <Notice
          kind="info"
          role="note"
          title="Stripe が、この森びとの支払いの受け付けを止めています"
          className="mt-4"
        >
          <p>この森びとの商品は、今、買えません。</p>
          <p>止まった日時: {formatDateTime(stripe.paymentsStoppedAt)}</p>
          {stripe.requirementsDeadline && (
            <p>情報を出す期限: {formatDateTime(stripe.requirementsDeadline)}</p>
          )}
        </Notice>
      )}
      <dl className="mt-4 space-y-3">
        {rows.map(([term, value]) => (
          <div key={term}>
            <dt className="text-note text-text-muted">{term}</dt>
            <dd className="break-all">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
