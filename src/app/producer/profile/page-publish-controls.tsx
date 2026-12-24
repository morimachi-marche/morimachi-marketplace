"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

import { buttonClass } from "@/components/button";

import { publishPageAction, unpublishPageAction } from "./actions";

// 森びとのページを公開するボタン(FR-334)。公開の5つの項目がそろっていないときは、押せない。
// 確認をはさまない。公開の前に、プレビューで確かめられ、公開したあとも「準備中にする」で戻せるためである。
export function PublishPageButton({ disabled }: { disabled: boolean }) {
  return (
    <form action={publishPageAction}>
      <PendingButton
        label="ページを公開する"
        pendingLabel="公開しています"
        disabled={disabled}
        className={buttonClass({ fullWidth: true })}
      />
    </form>
  );
}

// 公開中のページを、準備中に戻す(FR-335)。お客さんの表示が変わるため、押したあとに、起きることを示し、
// もう一度「準備中にする」を押したときだけ送る(記事の削除、下書きの削除と同じ形)。
export function UnpublishPage() {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className={buttonClass({ variant: "outline", fullWidth: true })}
      >
        準備中にする
      </button>
    );
  }
  return (
    <div
      role="group"
      aria-label="ページを準備中にする確認"
      className="flex flex-col gap-3 rounded-card border-2 border-border-strong bg-white p-4"
    >
      <p className="font-bold">ページを準備中にしますか。</p>
      <ul className="list-disc space-y-1 pl-6">
        <li>お客さんには「準備中」と表示されます。</li>
        <li>森びとの一覧と検索に出なくなります。</li>
        <li>商品は、そのまま販売されます。</li>
      </ul>
      <p>
        入力した内容は消えません。「ページを公開する」を押すと、もう一度公開できます。
      </p>
      <div className="grid grid-cols-2 gap-2">
        {/* 確認を示したら、変えない方を選んだ状態にする(押し間違いで準備中にしないため) */}
        <button
          type="button"
          autoFocus
          onClick={() => setConfirming(false)}
          className={buttonClass({ variant: "subtle", fullWidth: true })}
        >
          キャンセル
        </button>
        <form action={unpublishPageAction}>
          <PendingButton
            label="準備中にする"
            pendingLabel="準備中にしています"
            disabled={false}
            className={buttonClass({ variant: "outline", fullWidth: true })}
          />
        </form>
      </div>
    </div>
  );
}

function PendingButton({
  label,
  pendingLabel,
  disabled,
  className,
}: {
  label: string;
  pendingLabel: string;
  disabled: boolean;
  className: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={disabled || pending} className={className}>
      {pending ? pendingLabel : label}
    </button>
  );
}
