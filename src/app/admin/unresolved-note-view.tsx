import type { ReactNode } from "react";

import { BackLink } from "@/components/text-link";

import { formatAdminDateTime } from "./products/admin-product-list-view";
import { ShownHide } from "./shown-hide";

// 修正が済んでいないことを伝える前に示す、どの公開停止についてか、伝えると何が起きるか(SCR-048、SCR-049。Issue #478)。
// 商品と、森びとのページで、同じ形で使う。target は、相手(商品か森びと)を示す部分、form は、内容を入れるフォーム。
// 伝えるのは、修正の報告がある公開停止の1件についてだけである。公開停止は、解除しない。
export function UnresolvedNoteView({
  target,
  hide,
  form,
  back,
}: {
  target: ReactNode;
  hide: { reason: string; hiddenAt: string; fixReportedAt: string };
  form: ReactNode;
  back: { href: string; label: string };
}) {
  return (
    <>
      {target}
      <h2 className="mt-6 font-bold">修正の報告があった公開停止</h2>
      <div className="mt-2 rounded-card border border-border p-3">
        <ShownHide hide={hide} />
        <dl className="mt-2">
          <dt className="text-note text-text-muted">
            森びとが修正を報告した日時
          </dt>
          <dd>{formatAdminDateTime(hide.fixReportedAt)}</dd>
        </dl>
      </div>
      <p className="mt-6">伝えると、次のことが起きます。</p>
      <ul className="mt-2 list-disc space-y-1 pl-6">
        <li>この公開停止は、解除されません。</li>
        <li>
          この森びとに、下に入れた内容が、メールと、森びとの画面で届きます。
        </li>
        <li>
          この公開停止の「修正の報告があります」の表示は消えます。森びとは、修正して、もう一度報告できます。
        </li>
        <li>伝えた日時、操作した管理者、内容が記録されます。</li>
      </ul>
      {form}
      <p className="mt-6">
        <BackLink href={back.href}>{back.label}</BackLink>
      </p>
    </>
  );
}
