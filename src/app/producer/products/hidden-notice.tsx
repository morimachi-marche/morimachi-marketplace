import type { ReactNode } from "react";

import { Notice } from "@/components/notice";
import { TextLink } from "@/components/text-link";

// 管理者が公開停止にした商品に示す案内(SCR-037、SCR-038。FR-180、FR-181)。
// 森びとが、何が起きているか、なぜか、どうすれば戻るかを、通知のメールを開かなくても分かるようにする。
// 理由は、管理者が入れた文のまま示す。記録を読めなかったとき(reason が null)は、理由の行を出さない。
export function HiddenProductNotice({
  reason,
  children,
  className,
}: {
  reason: string | null;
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
      {reason ? (
        <p className="mt-2 break-all whitespace-pre-wrap">理由: {reason}</p>
      ) : null}
      <p className="mt-2">
        公開停止の基準は、
        <TextLink href="/producer-terms">利用規約(販売者向け)</TextLink>
        をご確認ください。
      </p>
      <p className="mt-2">
        内容を修正して保存すると、森町マルシェが確認して、公開停止を解除します。
      </p>
      {children}
    </Notice>
  );
}
