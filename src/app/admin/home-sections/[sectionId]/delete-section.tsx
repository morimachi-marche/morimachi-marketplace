"use client";

import { useState } from "react";

import { buttonClass } from "@/components/button";

import { deleteSectionAction } from "../actions";

// セクションの削除。編集の画面のいちばん下に置く。削除は元に戻せないため、押したあとに確認を示し、
// もう一度「削除する」を押したときだけ送る(記事の削除と同じ形)。
export function DeleteSection({
  sectionId,
  heading,
}: {
  sectionId: string;
  heading: string;
}) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className={buttonClass({ variant: "danger", fullWidth: true })}
      >
        このセクションを削除する
      </button>
    );
  }
  return (
    <div
      role="group"
      aria-label={`「${heading}」の削除の確認`}
      className="flex flex-col gap-3 rounded-card border-2 border-error bg-error-surface p-4"
    >
      <p className="font-bold">
        このセクションを削除しますか。元に戻せません。
      </p>
      <p>
        並べた商品や森びとは、削除されません。トップページから、このセクションがなくなります。
      </p>
      <div className="grid grid-cols-2 gap-2">
        {/* 確認を示したら、消さない方を選んだ状態にする(押し間違いで消さないため) */}
        <button
          type="button"
          autoFocus
          onClick={() => setConfirming(false)}
          className={buttonClass({ variant: "subtle", fullWidth: true })}
        >
          キャンセル
        </button>
        <form action={deleteSectionAction}>
          <input type="hidden" name="sectionId" value={sectionId} />
          <button
            type="submit"
            className={buttonClass({ variant: "danger", fullWidth: true })}
          >
            削除する
          </button>
        </form>
      </div>
    </div>
  );
}
