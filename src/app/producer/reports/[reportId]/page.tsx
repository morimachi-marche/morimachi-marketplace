import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { requireProducer } from "@/lib/current-producer";
import {
  getOwnProductReport,
  PRODUCT_REPORT_ANSWER_LABELS,
  PRODUCT_REPORT_TEXT_MAX_LENGTH,
} from "@/modules/product";

import { producerReportPath } from "../../producer-paths";
import { AnswerForm } from "./answer-form";
import { ReportAnswerView } from "./report-view";

export const metadata: Metadata = {
  title: "商品についての報告",
};

const ANSWERS = [
  {
    value: "handled",
    label: PRODUCT_REPORT_ANSWER_LABELS.handled,
    description: "商品の内容を直したとき",
  },
  {
    value: "no_problem",
    label: PRODUCT_REPORT_ANSWER_LABELS.no_problem,
    description: "内容を確かめて、直すところがなかったとき。理由を書きます",
  },
];

// 商品の報告に答えるページ(Issue #465)。「お知らせ」の行と、報告が届いた通知のメールから開く。
// 自分の商品への報告でないときと、記録にないときは、ページがないことを示す。
export default function ProducerReportPage({
  params,
}: PageProps<"/producer/reports/[reportId]">) {
  return (
    <main className="mx-auto w-full max-w-form-wide flex-1 px-4 py-8">
      {/* ログインの状態と森びとの役割は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <Report params={params} />
      </Suspense>
    </main>
  );
}

async function Report({
  params,
}: Pick<PageProps<"/producer/reports/[reportId]">, "params">) {
  const { reportId } = await params;
  const { accessToken, producer } = await requireProducer(
    producerReportPath(reportId),
  );
  const report = await getOwnProductReport(
    { accessToken, producerId: producer.producerId },
    reportId,
  );
  if (!report) {
    notFound();
  }
  return (
    <ReportAnswerView report={report}>
      <AnswerForm
        reportId={report.reportId}
        answers={ANSWERS}
        maxLength={PRODUCT_REPORT_TEXT_MAX_LENGTH}
      />
    </ReportAnswerView>
  );
}
