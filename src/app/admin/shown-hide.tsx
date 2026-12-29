import { formatAdminDateTime } from "./products/admin-product-list-view";

// 解除する公開停止(いつ、どの理由で公開停止にしたか)。管理者が、どの公開停止を解除するのかを確かめてから、解除できるようにする(FR-203)。
// 解除のフォームは、ここに示した公開停止の記録の id を送り、今の公開停止がこれと違うときは、解除されない(Issue #490)。
export function ShownHide({
  hide,
}: {
  hide: { reason: string; hiddenAt: string };
}) {
  return (
    <dl className="mt-3 space-y-3">
      <div>
        <dt className="text-note text-text-muted">公開停止にした日時</dt>
        <dd>{formatAdminDateTime(hide.hiddenAt)}</dd>
      </div>
      <div>
        <dt className="text-note text-text-muted">公開停止の理由</dt>
        <dd className="break-words whitespace-pre-wrap">{hide.reason}</dd>
      </div>
    </dl>
  );
}
