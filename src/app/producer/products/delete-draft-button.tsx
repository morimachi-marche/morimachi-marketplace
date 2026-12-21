"use client";

import { useState } from "react";

import { buttonClass } from "@/components/button";
import type { OwnProductsView } from "@/modules/product";

import { deleteDraftAction } from "./list-actions";

// 下書きの「削除する」ボタン(FR-323)。削除は元に戻せないため、押したあとに確認を示し、もう一度「削除する」を押したときだけ送る。
// 確認は、ブラウザーの確認の窓ではなく、カードの中に示す(スマートフォンでも、何を消すのかが分かるようにするため)。
export function DeleteDraftButton({
  productId,
  productName,
  page,
  view,
}: {
  productId: string;
  productName: string;
  page: number;
  view: OwnProductsView;
}) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className={buttonClass({ variant: "danger", fullWidth: true })}
      >
        削除する
      </button>
    );
  }
  return (
    <div
      role="group"
      aria-label={`「${productName}」の削除の確認`}
      className="col-span-2 flex flex-col gap-3 rounded-card border-2 border-error bg-error-surface p-4"
    >
      <p className="font-bold">この下書きを削除しますか。元に戻せません。</p>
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
        <form action={deleteDraftAction}>
          <input type="hidden" name="productId" value={productId} />
          <input type="hidden" name="page" value={page} />
          <input type="hidden" name="view" value={view} />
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
