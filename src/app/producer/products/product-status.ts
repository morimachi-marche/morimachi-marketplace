import type { StatusBadgeKind } from "@/components/status-badge";
import type { ProductListStatus } from "@/modules/product";

// 森びとの画面の、商品の札(商品の一覧のカード)。
// 「非公開」は、森びとが自分で下げた商品、「公開停止」は、管理者が止めた商品である。
export const PRODUCT_STATUS_BADGE: Record<
  ProductListStatus,
  { kind: StatusBadgeKind; label: string }
> = {
  draft: { kind: "preparing", label: "下書き" },
  archived: { kind: "archived", label: "非公開" },
  hidden: { kind: "stopped", label: "公開停止" },
  selling: { kind: "selling", label: "販売中" },
  stopped: { kind: "stopped", label: "販売停止中" },
  soldOut: { kind: "soldOut", label: "在庫切れ" },
};
