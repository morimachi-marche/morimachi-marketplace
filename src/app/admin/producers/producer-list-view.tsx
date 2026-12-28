import Link from "next/link";

import { Card } from "@/components/card";
import { BackLink, TEXT_LINK_CLASS } from "@/components/text-link";
import { isPaymentsStopped, type ProducerSummary } from "@/modules/producer";

import { producerDetailPath, PRODUCERS_PATH } from "./state";

const dateTimeFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  dateStyle: "medium",
  timeStyle: "short",
});

// 生産者の一覧(SCR-047)の、生産者の並び。生産者の詳細(SCR-048)へ移る(FR-196)。
// stoppedOnly のときは、Stripe が支払いの受け付けを止めている生産者だけを受け取り、そのことを示す(Issue #484。FR-136)。
export function ProducerList({
  producers,
  stoppedOnly,
}: {
  producers: ProducerSummary[];
  stoppedOnly: boolean;
}) {
  return (
    <section aria-labelledby="producers-heading" className="mt-8">
      <h2 id="producers-heading" className="font-heading text-heading">
        {stoppedOnly ? "Stripe が支払いの受け付けを止めている森びと" : "森びと"}
      </h2>
      {stoppedOnly && (
        <p className="mt-2">
          <BackLink href={PRODUCERS_PATH}>すべての森びとを見る</BackLink>
        </p>
      )}
      {producers.length === 0 ? (
        <p className="mt-4">
          {stoppedOnly
            ? "Stripe が支払いの受け付けを止めている森びとは、いません。"
            : "森びとは、まだいません。"}
        </p>
      ) : (
        <ul className="mt-4 space-y-4">
          {producers.map((producer) => (
            <ProducerItem
              key={producer.id}
              producer={producer}
              showStoppedBadge={!stoppedOnly}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

// 役割が外れた生産者も示し、外れた日時を示す(FR-196)。メールアドレスがないのは、会員のアカウントが消えたとき(退会)である。
// Stripe が支払いの受け付けを止めている生産者には、止まっていることと、止まった日時を示す(FR-136)。
// 止まっている生産者だけの一覧では、見出しが同じことを示すため、札は出さず、止まった日時だけを示す。
function ProducerItem({
  producer,
  showStoppedBadge,
}: {
  producer: ProducerSummary;
  showStoppedBadge: boolean;
}) {
  const label = producer.email ?? "メールアドレスなし(退会した会員)";
  return (
    <li>
      <Card className="p-4">
        <Link
          href={producerDetailPath(producer.id)}
          className={`font-bold break-all ${TEXT_LINK_CLASS}`}
        >
          {label}
        </Link>
        {isPaymentsStopped(producer) && producer.paymentsStoppedAt && (
          <p className="mt-2">
            {showStoppedBadge && (
              <span className="inline-flex items-center rounded-full border border-warning bg-warning-surface px-3 py-0.5 text-note leading-normal font-bold text-warning">
                支払いの受け付けが止まっています
              </span>
            )}
            <span className="mt-1 block text-card text-text-muted">
              止まった日時:{" "}
              {dateTimeFormat.format(new Date(producer.paymentsStoppedAt))}
            </span>
          </p>
        )}
        <p className="mt-1 text-card text-text-muted">
          役割が付いた日時:{" "}
          {dateTimeFormat.format(new Date(producer.roleGrantedAt))}
          {producer.removedAt && (
            <>
              <br />
              役割が外れた日時:{" "}
              {dateTimeFormat.format(new Date(producer.removedAt))}
            </>
          )}
        </p>
      </Card>
    </li>
  );
}
