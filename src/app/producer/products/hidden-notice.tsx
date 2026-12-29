import type { ReactNode } from "react";

import { Notice } from "@/components/notice";
import { TextLink } from "@/components/text-link";

const dateFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  dateStyle: "long",
});

// 森びとに示す、解除されていない公開停止の1件(理由と、公開停止にした日時)。
export type ShownHideReason = { reason: string; hiddenAt: string };

// 解除されていない公開停止の理由を、すべて並べる(FR-180、FR-302。Issue #492)。公開停止は、問題1件ごとの記録で、
// 森びとは、すべての理由について修正する。理由は、管理者が入れた文のまま示す。
// 商品の案内(下の HiddenProductNotice)と、森びとのページの案内(profile/page-status.tsx の PageHiddenNotice)で使う。
export function HideReasons({ hides }: { hides: ShownHideReason[] }) {
  return (
    <>
      <p className="mt-3 font-bold">
        理由({hides.length.toLocaleString("ja-JP")}件)
      </p>
      <ul aria-label="公開停止の理由" className="mt-1 space-y-2">
        {hides.map((hide, index) => (
          <li
            key={`${hide.hiddenAt}-${index}`}
            className="rounded-input border border-border bg-white p-3"
          >
            <p className="text-note text-text-muted">
              {dateFormat.format(new Date(hide.hiddenAt))}
            </p>
            <p className="mt-1 break-words whitespace-pre-wrap">
              {hide.reason}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}

// 管理者が公開停止にした商品に示す案内(SCR-037、SCR-038。FR-180、FR-181)。
// 森びとが、何が起きているか、なぜか、どうすれば戻るかを、通知のメールを開かなくても分かるようにする。
// 解除されていない公開停止の理由を、すべて示す。記録を読めなかったとき(hides が空)は、理由を出さない。
export function HiddenProductNotice({
  hides,
  children,
  className,
}: {
  hides: ShownHideReason[];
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
      <p className="mt-2">
        {hides.length > 1
          ? "すべての理由について、内容を修正して保存すると、森町マルシェが確認して、公開停止を解除します。"
          : "内容を修正して保存すると、森町マルシェが確認して、公開停止を解除します。"}
      </p>
      {children}
    </Notice>
  );
}
