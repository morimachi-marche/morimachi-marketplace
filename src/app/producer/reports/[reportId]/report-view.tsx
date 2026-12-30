import type { ReactNode } from "react";

import { Notice } from "@/components/notice";
import { BackLink, TextLink } from "@/components/text-link";
import {
  formatAnswerDue,
  type OwnProductReport,
  PRODUCT_REPORT_ANSWER_LABELS,
  PRODUCT_REPORT_KIND_LABELS,
} from "@/modules/product";

import { PRODUCER_NOTICES_PATH } from "../../producer-paths";
import { productEditPath } from "../../products/state";

const dateTimeFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  month: "long",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

// 商品の報告に答えるページの中身。ページ(page.tsx)が読んだ値を受け取って示すだけにする
// (作業環境で、データベースなしに画面を確かめるため)。
// だれが報告したかは、示さない。すでに答えた報告では、フォームの代わりに、送った答えを示す。
export function ReportAnswerView({
  report,
  children,
}: {
  report: OwnProductReport;
  // フォーム。
  children: ReactNode;
}) {
  return (
    <>
      <p>
        <BackLink href={PRODUCER_NOTICES_PATH}>お知らせに戻る</BackLink>
      </p>
      <h1 className="mt-4 font-heading text-title">
        {report.answer ? "商品についての報告" : "商品についての報告に答える"}
      </h1>
      <dl className="mt-6 border-t border-border">
        <Row term="商品">{report.name ?? "名前のない商品"}</Row>
        <Row term="報告の種類">{PRODUCT_REPORT_KIND_LABELS[report.kind]}</Row>
        <Row term="届いた日時">
          {dateTimeFormat.format(new Date(report.reportedAt))}
        </Row>
        {report.answer ? null : (
          <Row term="答える期限">
            {formatAnswerDue(report.answerDueOn)}
            {report.overdue ? "(過ぎています)" : ""}
          </Row>
        )}
        <Row term="内容">
          <span className="whitespace-pre-wrap">{report.body}</span>
        </Row>
        {report.answer ? (
          <Row term="あなたの答え">
            {PRODUCT_REPORT_ANSWER_LABELS[report.answer.answer]}(
            {dateTimeFormat.format(new Date(report.answer.answeredAt))})
            {report.answer.reason ? (
              <span className="mt-1 block whitespace-pre-wrap">
                {report.answer.reason}
              </span>
            ) : null}
          </Row>
        ) : null}
      </dl>
      <p className="mt-2">
        <TextLink
          href={productEditPath(report.productId)}
          className="inline-flex min-h-11 items-center"
        >
          この商品を編集する
        </TextLink>
      </p>
      {report.answer ? null : (
        <>
          <Notice kind="info" role="note" className="mt-4">
            <p>お客さんからの報告です。だれが報告したかは、表示されません。</p>
            <p className="mt-2">
              答えは、お客さんには届きません。
              {report.kind === "safety"
                ? "安全に関わる報告のため、森町マルシェにも届いています。"
                : report.overdue
                  ? "答える期限を過ぎたため、森町マルシェにも届いています。"
                  : "期限までに答えがないときは、森町マルシェに届きます。"}
            </p>
          </Notice>
          {children}
        </>
      )}
    </>
  );
}

function Row({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 border-b border-border py-3">
      <dt className="w-24 shrink-0 font-bold">{term}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}
