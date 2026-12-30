import Link from "next/link";

import {
  formatAnswerDue,
  type OwnUnansweredReport,
  PRODUCT_REPORT_KIND_LABELS,
} from "@/modules/product";

import { producerReportPath } from "./producer-paths";

// お知らせのページに示す、お客さんから届いた、まだ答えていない商品の報告(Issue #465)。答える期限の早い順に並べる。
// 1件につき1行で、答える期限、種類、商品の名前を示す。同じ商品への報告も、1件ずつ別の行にする(1件ずつ答えるため)。
// 内容は、ここには出さない(お知らせのページを、長い文で埋めないため)。行を押すと、答えるページへ移る。答えると、行は消える。
export function ProductReportNotices({
  reports,
}: {
  reports: OwnUnansweredReport[];
}) {
  if (reports.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="product-reports-heading" className="mt-6">
      <h2 id="product-reports-heading" className="font-bold">
        お客さんから、商品についての報告が届いています
      </h2>
      <p className="mt-1 text-note text-text-muted">
        押すと、内容を確かめて、答えられます。
      </p>
      <ul
        aria-label="まだ答えていない報告"
        className="mt-2 overflow-hidden rounded-card border border-border"
      >
        {reports.map((report) => (
          <li
            key={report.reportId}
            className="border-b border-border last:border-b-0"
          >
            <Link
              href={producerReportPath(report.reportId)}
              className="flex min-h-14 items-center gap-3 px-4 py-2 text-text no-underline hover:bg-brand-surface"
            >
              <span className="min-w-0 flex-1">
                <span
                  className={`block text-note ${report.overdue ? "font-bold text-error" : "text-text-muted"}`}
                >
                  {report.overdue
                    ? `答える期限を過ぎています(${formatAnswerDue(report.answerDueOn)})`
                    : `答える期限 ${formatAnswerDue(report.answerDueOn)}`}
                </span>
                <span className="block break-words">
                  {report.name ?? "名前のない商品"}
                </span>
                <span className="block text-note text-text-muted">
                  {PRODUCT_REPORT_KIND_LABELS[report.kind]}
                </span>
              </span>
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="shrink-0 text-text-muted"
              >
                <path d="M9 6l6 6-6 6" />
              </svg>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
