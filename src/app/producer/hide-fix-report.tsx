"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

import { buttonClass } from "@/components/button";
import { SubmitResult } from "@/components/submit-result";

// 公開停止の商品と森びとのページの修正を、森町マルシェに報告するボタン(SCR-038、SCR-039。Issue #478)。
// 保存と報告は、分ける。保存のボタンは、保存だけを行い、すべて直して保存したあとに、このボタンを1回押す。
// 商品の編集の画面と、森びとの情報の画面で、同じ形にする(森びとが覚える決まりを、1つにするため)。
// hideRecordIds は、この画面に示している、解除されていない公開停止の記録の id。報告は、示していた公開停止にだけ記録する
// (画面を開いたあとに追加された公開停止を、見ていないのに「修正した」と記録しないため)。
// children は、報告する対象を決める、追加の hidden の入力(商品の id)。
export function HideFixReport({
  action,
  hideRecordIds,
  children,
}: {
  action: (formData: FormData) => Promise<void>;
  hideRecordIds: string[];
  children?: ReactNode;
}) {
  return (
    <form action={action} className="mt-4">
      {children}
      {hideRecordIds.map((id) => (
        <input key={id} type="hidden" name="shownHideId" value={id} />
      ))}
      <ReportButton />
    </form>
  );
}

// 報告した直後の、結果の文。報告のボタンのあった場所に示す(報告が済んだあとは、ボタンを出さない)。
// 案内の帯の中に置くため、帯を重ねず、白い枠で示す。
export function HideFixReported({ result }: { result: string }) {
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
