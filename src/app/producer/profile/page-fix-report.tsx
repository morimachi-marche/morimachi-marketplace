"use client";

import { useFormStatus } from "react-dom";

import { buttonClass } from "@/components/button";
import { SubmitResult } from "@/components/submit-result";

import { reportPageFixAction } from "./actions";

// 公開停止のページの修正を、森町マルシェに報告するボタン(SCR-039。Issue #478)。
// この画面は、保存のボタンが欄ごとに分かれ、画像は選んだ時点で保存し、記事は別のページで保存する。
// そのため、商品の編集の画面(保存のボタンが1つ)と違い、保存と報告を分ける。すべて直して保存したあとに、1回押す。
// hideRecordIds は、この画面に示している、解除されていない公開停止の記録の id。報告は、示していた公開停止にだけ記録する
// (画面を開いたあとに追加された公開停止を、見ていないのに「修正した」と記録しないため)。
export function PageFixReport({ hideRecordIds }: { hideRecordIds: string[] }) {
  return (
    <form action={reportPageFixAction} className="mt-4">
      {hideRecordIds.map((id) => (
        <input key={id} type="hidden" name="shownHideId" value={id} />
      ))}
      <ReportButton />
    </form>
  );
}

// 報告した直後の、結果の文。報告のボタンのあった場所に示す(報告が済んだあとは、ボタンを出さない)。
// 案内の帯の中に置くため、帯を重ねず、白い枠で示す。
export function PageFixReported({ result }: { result: string }) {
  return (
    <div className="mt-4">
      <SubmitResult pending={false}>
        <p
          role="status"
          className="rounded-input border border-border bg-white p-3 font-bold"
        >
          {result}
        </p>
      </SubmitResult>
    </div>
  );
}

function ReportButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={buttonClass({ fullWidth: true })}
    >
      {pending ? "報告しています" : "修正を報告する"}
    </button>
  );
}
