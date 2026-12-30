import Link from "next/link";

import { Notice } from "@/components/notice";
import { BackLink, TEXT_LINK_CLASS } from "@/components/text-link";

import type { AdminProductDetail } from "../../admin-product-detail-view";
import { adminProductPath, adminProductPreviewPath } from "../../state";
import { producerNameText } from "../../../producer-identity";
import { ShownHide } from "../../../shown-hide";
import { ReasonForm } from "./reason-form";

// 理由を入れるページ(公開停止にする、公開停止を追加する、解除する)の中身。ページ(page.tsx)が読んだ値を受け取って示すだけにする
// (作業環境で、ログインなしに画面を確かめるため)。

// 相手の商品と、その森びと。
export function TargetSummary({ detail }: { detail: AdminProductDetail }) {
  return (
    <dl className="mt-6 space-y-3">
      <div>
        <dt className="text-note text-text-muted">商品</dt>
        <dd className="break-words">{detail.name}</dd>
      </div>
      <div>
        <dt className="text-note text-text-muted">森びと</dt>
        <dd className="break-words">{producerNameText(detail.producerName)}</dd>
      </div>
    </dl>
  );
}

// 商品を公開停止にする前に示す、起きることと、理由のフォーム(FR-177)。
export function HideConfirmation({
  detail,
  maxLength,
}: {
  detail: AdminProductDetail;
  maxLength: number;
}) {
  return (
    <>
      <TargetSummary detail={detail} />
      <p className="mt-6">
        公開停止にするのは、この商品を表示し続けると、お客さんに害が及ぶなど、放置できない問題があるときだけです。テキストの誤りや説明の不足は、公開停止の理由になりません。
      </p>
      <p className="mt-4">公開停止にすると、次のことが起きます。</p>
      <ul className="mt-2 list-disc space-y-1 pl-6">
        <li>
          お客さんには、この商品が表示されなくなり、新しい注文は受け付けません。
        </li>
        <li>すでにある注文と、この森びとのほかの商品は、変わりません。</li>
        <li>この森びとに、下に入れた理由が、メールで届きます。</li>
        <li>
          この森びとは、公開停止の間も商品を編集できますが、自分では公開停止を解除できません。
        </li>
        <li>公開停止にした日時、操作した管理者、理由が記録されます。</li>
      </ul>
      <ReasonForm
        mode="hide"
        productId={detail.productId}
        maxLength={maxLength}
      />
      <p className="mt-6">
        <BackLink href={adminProductPath(detail.productId)}>
          公開停止にせずに、商品の詳細に戻る
        </BackLink>
      </p>
    </>
  );
}

// 公開停止の商品に、別の理由の公開停止を追加する前に示す、起きることと、理由のフォーム(FR-177。Issue #492)。
// openCount は、今、解除していない公開停止の件数である。
export function AddHideConfirmation({
  detail,
  openCount,
  maxLength,
}: {
  detail: AdminProductDetail;
  openCount: number;
  maxLength: number;
}) {
  return (
    <>
      <TargetSummary detail={detail} />
      <Notice kind="info" role="note" className="mt-4">
        この商品は、すでに公開停止になっています(解除していないものが
        {openCount.toLocaleString("ja-JP")}
        件)。別の問題が見つかったときに、公開停止を追加します。
      </Notice>
      <p className="mt-6">追加すると、次のことが起きます。</p>
      <ul className="mt-2 list-disc space-y-1 pl-6">
        <li>
          商品は、公開停止のままです。追加した公開停止も解除するまで、お客さんには表示されません。
        </li>
        <li>この森びとに、下に入れた理由が、メールで届きます。</li>
        <li>追加した日時、操作した管理者、理由が記録されます。</li>
      </ul>
      <ReasonForm
        mode="add"
        productId={detail.productId}
        maxLength={maxLength}
      />
      <p className="mt-6">
        <BackLink href={adminProductPath(detail.productId)}>
          追加せずに、商品の詳細に戻る
        </BackLink>
      </p>
    </>
  );
}

// 商品の公開停止を1件、解除する前に示す、起きることと、理由のフォーム(FR-183、FR-221)。
// hide は、解除する1件である。remaining は、ほかに残る、解除していない公開停止の件数で、1以上のときは、
// 解除しても、商品は表示に戻らない。
export function UnhideConfirmation({
  detail,
  hide,
  remaining,
  maxLength,
}: {
  detail: AdminProductDetail;
  hide: { recordId: string; reason: string; hiddenAt: string };
  remaining: number;
  maxLength: number;
}) {
  const removed = detail.producerRemoved;
  const archived = detail.status === "archived";

  return (
    <>
      <TargetSummary detail={detail} />
      <h2 className="mt-6 font-bold">解除する公開停止</h2>
      <div className="mt-2 rounded-card border border-border p-3">
        <ShownHide hide={hide} />
      </div>
      {remaining > 0 ? (
        <Notice kind="info" role="note" className="mt-4">
          この商品には、ほかに、解除していない公開停止が
          {remaining.toLocaleString("ja-JP")}
          件あります。この1件を解除しても、商品は、お客さんに表示されないままです。
        </Notice>
      ) : null}
      <p className="mt-6">解除すると、次のことが起きます。</p>
      <ul className="mt-2 list-disc space-y-1 pl-6">
        {remaining > 0 ? (
          <>
            <li>上の公開停止だけを解除します。ほかの公開停止は、残ります。</li>
            {removed ? (
              <li>この森びとには、メールは届きません。</li>
            ) : (
              <li>この森びとに、下に入れた理由が、メールで届きます。</li>
            )}
          </>
        ) : removed ? (
          <>
            <li>
              この森びとは、役割が外れているため、解除しても、商品は表示されないままです。
            </li>
            <li>この森びとには、メールは届きません。</li>
          </>
        ) : (
          <>
            <li>
              {archived
                ? "この商品は、森びとが非公開にしているため、解除しても、お客さんには表示されないままです。"
                : "この商品が、お客さんに表示されるようになります。公開停止の間に森びとが変えた内容が、そのまま出ます。"}
            </li>
            <li>この森びとに、下に入れた理由が、メールで届きます。</li>
          </>
        )}
        <li>解除した日時、操作した管理者、理由が記録されます。</li>
      </ul>
      {!removed && !archived ? (
        <p className="mt-4">
          解除する前に、
          <Link
            href={adminProductPreviewPath(detail.productId)}
            className={TEXT_LINK_CLASS}
          >
            商品の内容
          </Link>
          で、上の理由の点が修正されていることを確かめてください。
        </p>
      ) : null}
      <ReasonForm
        mode="unhide"
        productId={detail.productId}
        hideRecordId={hide.recordId}
        maxLength={maxLength}
      />
      <p className="mt-6">
        <BackLink href={adminProductPath(detail.productId)}>
          解除せずに、商品の詳細に戻る
        </BackLink>
      </p>
    </>
  );
}
