// 商品やページの状態を示す札。色だけで伝えず、必ず文字を入れる。
export type StatusBadgeKind =
  | "selling" // 販売中
  | "soldOut" // 在庫切れ
  | "stopped" // 販売停止中
  | "preparing" // 準備中
  | "archived"; // 非公開(森びとが自分で下げた商品。お客さんに見えない)

const KINDS: Record<StatusBadgeKind, string> = {
  selling: "border border-brand bg-brand-surface text-brand-dark",
  soldOut: "border border-border-strong bg-surface-muted text-text",
  stopped: "bg-text text-white",
  preparing: "bg-disabled text-text",
  archived: "border border-border-strong bg-white text-text-muted",
};

export function StatusBadge({
  kind,
  children,
}: {
  kind: StatusBadgeKind;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-0.5 text-note leading-normal font-bold ${KINDS[kind]}`}
    >
      {children}
    </span>
  );
}
