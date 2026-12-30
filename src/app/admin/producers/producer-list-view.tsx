import Link from "next/link";

import { Card } from "@/components/card";
import { StatusBadge } from "@/components/status-badge";
import { BackLink, TEXT_LINK_CLASS } from "@/components/text-link";
import { isPaymentsStopped, type ProducerSummary } from "@/modules/producer";

import { producerEmailText, producerNameText } from "../producer-identity";
import { producerDetailPath, PRODUCERS_PATH } from "./state";

const dateTimeFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  dateStyle: "medium",
  timeStyle: "short",
});

// 生産者の一覧(SCR-047)の、生産者の並び。生産者の詳細(SCR-048)へ移る(FR-196)。
// only が payments_stopped のときは、Stripe が支払いの受け付けを止めている生産者だけを受け取り、そのことを示す(Issue #484。FR-136)。
// only が page_fix_reported のときは、ページの修正の報告があった生産者だけを受け取り、そのことを示す(Issue #478)。
// ダッシュボードの件数と、開いた先に並ぶ数を、同じにするためである。
const ONLY_TEXTS = {
  payments_stopped: {
    heading: "Stripe が支払いの受け付けを止めている森びと",
    empty: "Stripe が支払いの受け付けを止めている森びとは、いません。",
  },
  page_fix_reported: {
    heading: "ページの修正の報告があった森びと",
    empty: "ページの修正の報告があった森びとは、いません。",
  },
} as const;

export type ProducerListOnly = keyof typeof ONLY_TEXTS;

export function ProducerList({
  producers,
  only,
}: {
  producers: ProducerSummary[];
  only: ProducerListOnly | null;
}) {
  const stoppedOnly = only === "payments_stopped";
  return (
    <section aria-labelledby="producers-heading" className="mt-8">
      <h2 id="producers-heading" className="font-heading text-heading">
        {only ? ONLY_TEXTS[only].heading : "森びと"}
      </h2>
      {only && (
        <p className="mt-2">
          <BackLink href={PRODUCERS_PATH}>すべての森びとを見る</BackLink>
        </p>
      )}
      {producers.length === 0 ? (
        <p className="mt-4">
          {only ? ONLY_TEXTS[only].empty : "森びとは、まだいません。"}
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

// 生産者の名前を見出しにし、その下にメールアドレスを示す(Issue #497)。名前がまだない生産者は、メールアドレスで見分ける。
// 役割が外れた生産者も示し、外れた日時を示す(FR-196)。
// Stripe が支払いの受け付けを止めている生産者には、止まっていることと、止まった日時を示す(FR-136)。
// 止まっている生産者だけの一覧では、見出しが同じことを示すため、札は出さず、止まった日時だけを示す。
// ページが公開停止の生産者にだけ、「ページを公開停止中」の札を示す(Issue #478)。「公開停止」だけでは、生産者本人が
// 止められているのか、ページだけなのかが分からないため、ページであることを札に書く。
// ページの修正の報告がある生産者には、そのことと、最後に報告した日時を示す。
function ProducerItem({
  producer,
  showStoppedBadge,
}: {
  producer: ProducerSummary;
  showStoppedBadge: boolean;
}) {
  return (
    <li>
      <Card className="p-4">
        <Link
          href={producerDetailPath(producer.id)}
          className={`font-bold break-words ${TEXT_LINK_CLASS}`}
        >
          {producerNameText(producer.name)}
        </Link>
        <p className="text-card break-all">
          {producerEmailText(producer.email)}
        </p>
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
        {producer.pageHidden && (
          <p className="mt-2 flex flex-wrap gap-2">
            <StatusBadge kind="stopped">ページを公開停止中</StatusBadge>
            {producer.pageFixReportedAt && (
              <span className="inline-flex items-center rounded-full border border-warning bg-warning-surface px-3 py-0.5 text-note leading-normal font-bold text-warning">
                修正の報告があります
              </span>
            )}
            {producer.pageFixReportedAt && (
              <span className="block w-full text-card text-text-muted">
                最後に報告した日時:{" "}
                {dateTimeFormat.format(new Date(producer.pageFixReportedAt))}
              </span>
            )}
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
