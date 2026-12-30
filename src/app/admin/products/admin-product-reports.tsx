import Link from "next/link";
import type { ReactNode } from "react";

import { buttonClass } from "@/components/button";
import { TEXT_LINK_CLASS } from "@/components/text-link";
import {
  type AdminProductReport,
  formatAnswerDue,
  PRODUCT_REPORT_ANSWER_LABELS,
  PRODUCT_REPORT_KIND_LABELS,
} from "@/modules/product";

import { formatAdminDateTime } from "../date-time";

// 商品への報告の1件(SCR-049。Issue #465)。種類、届いた日時、内容、森びとの答えを示す。
// 「対応が要る商品」の一覧と、商品の詳細で、同じ形で使う。
export function AdminReport({
  report,
  children,
}: {
  report: AdminProductReport;
  // 商品の詳細だけに足すもの(報告した会員、「対応済み」のボタンか、対応済みにした記録)。
  children?: ReactNode;
}) {
  return (
    <>
      <p className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center rounded-full border px-3 py-0.5 text-note leading-normal font-bold ${
            report.kind === "safety"
              ? "border-warning bg-warning-surface text-warning"
              : "border-border-strong bg-surface-muted text-text"
          }`}
        >
          {PRODUCT_REPORT_KIND_LABELS[report.kind]}
        </span>
        <span className="text-note text-text-muted">
          {formatAdminDateTime(report.reportedAt)} に届いた
        </span>
      </p>
      <p className="mt-1 break-words whitespace-pre-wrap">{report.body}</p>
      <div className="mt-2 rounded-input bg-surface-muted px-3 py-2 text-card">
        <AnswerText report={report} />
      </div>
      {children}
    </>
  );
}

function AnswerText({ report }: { report: AdminProductReport }) {
  const due = formatAnswerDue(report.answerDueOn, { withYear: true });
  if (!report.answer) {
    return (
      <p>
        {report.overdue
          ? `森びとは、答えていません(答える期限 ${due} を過ぎました)。`
          : `森びとは、まだ答えていません(答える期限 ${due})。`}
      </p>
    );
  }
  return (
    <>
      <p>
        森びとの答え:{" "}
        <span className="font-bold">
          {PRODUCT_REPORT_ANSWER_LABELS[report.answer.answer]}
        </span>
        ({formatAdminDateTime(report.answer.answeredAt)}
        {report.overdue ? "。答える期限のあとの答えです" : ""})
      </p>
      {report.answer.reason ? (
        <p className="break-words whitespace-pre-wrap">
          理由: {report.answer.reason}
        </p>
      ) : null}
    </>
  );
}

// 商品の詳細(SCR-049)の「この商品への報告」。対応が要らない報告も、すべて示す。報告のない商品では、節を出さない。
// 「対応済み」は、報告の1件ごとに置く。一覧には置かない(内容を見ずに押せる形を避けるため。「確認した」と同じ)。
// hidePath は、公開停止にする(公開停止を追加する)手続きの入口。できない商品では null。
export function AdminProductReportSection({
  reports,
  hidePath,
  closeForm,
}: {
  reports: AdminProductReport[];
  hidePath: { href: string; label: string } | null;
  closeForm: (reportId: string, button: ReactNode) => ReactNode;
}) {
  if (reports.length === 0) {
    return null;
  }
  const needsAdmin = reports.some((report) => report.needsAdmin);
  return (
    <section aria-labelledby="product-reports-heading" className="mt-10">
      <h2 id="product-reports-heading" className="font-heading text-heading">
        この商品への報告
      </h2>
      {needsAdmin ? (
        <p className="mt-4">
          対応を終えたら、「対応済み」を押してください。「対応が要る商品」から外れます。
          {hidePath
            ? "商品を止める必要があるときは、公開停止にしてください。"
            : ""}
        </p>
      ) : (
        <p className="mt-4">対応が要る報告はありません。</p>
      )}
      {needsAdmin && hidePath ? (
        <p className="mt-2">
          <Link href={hidePath.href} className={TEXT_LINK_CLASS}>
            {hidePath.label}
          </Link>
        </p>
      ) : null}
      <ul aria-label="この商品への報告" className="mt-4 space-y-3">
        {reports.map((report) => (
          <li
            key={report.reportId}
            className="rounded-card border border-border p-3"
          >
            <AdminReport report={report}>
              <p className="mt-2 text-note break-all text-text-muted">
                報告した会員: {report.reporterEmail ?? "退会した会員"}
              </p>
              {report.closed ? (
                <p className="mt-1 text-note break-all text-text-muted">
                  対応済み({formatAdminDateTime(report.closed.closedAt)}
                  。押した管理者:{" "}
                  {report.closed.closedByEmail ?? "外した管理者"})
                </p>
              ) : report.needsAdmin ? (
                <div className="mt-3">
                  {closeForm(
                    report.reportId,
                    <button
                      type="submit"
                      className={buttonClass({ fullWidth: true })}
                    >
                      対応済み
                    </button>,
                  )}
                </div>
              ) : null}
            </AdminReport>
          </li>
        ))}
      </ul>
    </section>
  );
}
