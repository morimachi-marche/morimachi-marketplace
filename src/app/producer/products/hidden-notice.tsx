import type { ReactNode } from "react";

import { Notice } from "@/components/notice";
import { TextLink } from "@/components/text-link";

import { HideFixReport, HideFixReported } from "../hide-fix-report";
import { reportProductFixAction } from "./actions";
import { isFixReported } from "./state";

const dateFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  dateStyle: "long",
});

// 森びとに示す、解除されていない公開停止の1件(理由と、公開停止にした日時)。
// fixReportedAt は、森びとが修正を報告し、森町マルシェ(管理者)がまだ答えていないときの、報告した日時(Issue #478)。
// unresolvedNote は、管理者が、修正が済んでいないことを伝えたときの、その内容と日時。どちらも、ないときは null。
// recordId は、「公開停止にした」記録の id で、修正を報告するときに、画面に示していた公開停止として渡す。
export type ShownHideReason = {
  recordId: string;
  reason: string;
  hiddenAt: string;
  fixReportedAt: string | null;
  unresolvedNote: { body: string; sentAt: string } | null;
};

// 解除されていない公開停止の理由を、すべて並べる(FR-180、FR-302。Issue #492)。公開停止は、問題1件ごとの記録で、
// 森びとは、すべての理由について修正する。理由は、管理者が入れた文のまま示す。
// 理由の1件ごとに、その下に、森町マルシェが修正が済んでいないと伝えた内容と、修正を報告したことを示す(Issue #478)。
// 修正の報告は、商品(ページ)ごとに1回の操作だが、森町マルシェは、公開停止の1件ごとに答えるためである。
// 商品の案内(下の HiddenProductNotice)と、森びとのページの案内(profile/page-status.tsx の PageHiddenNotice)で使う。
export function HideReasons({ hides }: { hides: ShownHideReason[] }) {
  return (
    <>
      <p className="mt-3 font-bold">
        理由({hides.length.toLocaleString("ja-JP")}件)
      </p>
      <ul aria-label="公開停止の理由" className="mt-1 space-y-2">
        {hides.map((hide) => (
          <li
            key={hide.recordId}
            className="rounded-input border border-border bg-white p-3"
          >
            <p className="text-note text-text-muted">
              {dateFormat.format(new Date(hide.hiddenAt))}
            </p>
            <p className="mt-1 break-words whitespace-pre-wrap">
              {hide.reason}
            </p>
            {hide.unresolvedNote ? (
              <div className="mt-3 border-t border-border pt-3">
                <p className="font-bold">
                  森町マルシェが確認しました。修正は、まだ済んでいません(
                  {dateFormat.format(new Date(hide.unresolvedNote.sentAt))})
                </p>
                <p className="mt-1 break-words whitespace-pre-wrap">
                  {hide.unresolvedNote.body}
                </p>
              </div>
            ) : null}
            {hide.fixReportedAt ? (
              <p className="mt-3 border-t border-border pt-3">
                修正を報告しました(
                {dateFormat.format(new Date(hide.fixReportedAt))}
                )。森町マルシェの確認をお待ちください。
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}

// 管理者が公開停止にした商品に示す案内(SCR-037、SCR-038。FR-180、FR-181)。
// 森びとが、何が起きているか、なぜか、どうすれば戻るかを、通知のメールを開かなくても分かるようにする。
// 解除されていない公開停止の理由を、すべて示す。記録を読めなかったとき(hides が空)は、理由を出さない。
// 保存と報告は、分ける(森びとの情報の画面と同じ形)。商品の編集の画面では、report を渡し、案内の中に「修正を報告する」を置く。
// 商品の一覧では、report を渡さず、編集の画面で報告するよう案内する。
// 報告を求める文とボタンは、すべての理由について報告が済んでいる間は、出さない(isFixReported)。
// 報告した直後だけ、ボタンのあった場所に、結果の文(report.result)を示す。
export function HiddenProductNotice({
  hides,
  report,
  children,
  className,
}: {
  hides: ShownHideReason[];
  report?: { productId: string; result: string | null };
  // 案内のあとに置く、次の操作へのリンク。
  children?: ReactNode;
  className?: string;
}) {
  return (
    <Notice
      kind="info"
      title="この商品は、公開停止になっています"
      role="note"
      className={className}
    >
      <p>
        森町マルシェが、この商品を公開停止にしています。お客さんには表示されず、新しい注文は受け付けません。すでに受けた注文は、変わりません。
      </p>
      {hides.length > 0 ? <HideReasons hides={hides} /> : null}
      <p className="mt-3">
        公開停止の基準は、
        <TextLink href="/producer-terms">利用規約(販売者向け)</TextLink>
        をご確認ください。
      </p>
      {isFixReported(hides) ? (
        report?.result ? (
          <HideFixReported result={report.result} />
        ) : null
      ) : (
        <>
          <p className="mt-3">
            {hides.length > 1 ? "すべての理由について、" : ""}
            内容を修正して保存したあと、
            {report ? "下の" : "編集の画面の"}
            「修正を報告する」を押してください。森町マルシェが確認して、公開停止を解除します。
          </p>
          {report && hides.length > 0 ? (
            <HideFixReport
              action={reportProductFixAction}
              hideRecordIds={hides.map((hide) => hide.recordId)}
            >
              <input type="hidden" name="productId" value={report.productId} />
            </HideFixReport>
          ) : null}
        </>
      )}
      {children}
    </Notice>
  );
}
