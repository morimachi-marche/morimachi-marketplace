import type { ReactNode } from "react";

import { Notice } from "@/components/notice";

const dateFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  dateStyle: "long",
});

// 森町マルシェ(管理者)が、商品について気づいた点を伝えたときの案内(SCR-037、SCR-038。Issue #466)。
// 商品は、公開されたままである。内容は、管理者が入れた文のまま示す。
// 修正するかどうかは、森びとが決める。修正を求める案内と受け取られないように、そのことを、内容のすぐあとに示す。
// 森びとは、返事を書かない。管理者が確認を終えると、この案内は消える。
export function AdminNoteNotice({
  body,
  sentAt,
  children,
  className,
}: {
  body: string;
  sentAt: string;
  // 案内のあとに置く、次の操作へのリンク。
  children?: ReactNode;
  className?: string;
}) {
  return (
    <Notice
      kind="info"
      title="森町マルシェから、気づいた点が届いています"
      role="note"
      className={className}
    >
      <p className="text-note text-text-muted">
        {dateFormat.format(new Date(sentAt))}
      </p>
      <p className="mt-2 break-all whitespace-pre-wrap">{body}</p>
      <p className="mt-2">修正するかどうかは、あなたが決めてください。</p>
      {children}
    </Notice>
  );
}
