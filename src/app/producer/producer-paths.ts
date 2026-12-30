// 森びとの画面のメニューの項目と、ページの URL(Issue #481)。
// 画面では、生産者を「森びと」と書く(用語集)。
// 注文一覧(SCR-033)と、売上と入金(SCR-042)は、それぞれの機能を作る作業で中身を作る。
// それまでは、名前に「(仮)」を付け、準備中であることを示すページを開く(preparing が true の項目)。

export const PRODUCER_NOTICES_PATH = "/producer";
export const PRODUCER_ORDERS_PATH = "/producer/orders";
export const PRODUCER_PRODUCTS_PATH = "/producer/products";
export const PRODUCER_SALES_PATH = "/producer/sales";
export const PRODUCER_SETTINGS_PATH = "/producer/settings";
// 売上の受け取り(SCR-040、SCR-041)。基本設定の中のページ。
export const PRODUCER_PAYOUT_PATH = "/producer/payout";
// 森びとの情報(SCR-039)。基本設定の中のページ。
export const PRODUCER_PROFILE_PATH = "/producer/profile";

// 商品の報告に答えるページ(Issue #465)。「お知らせ」の中のページ。
export const PRODUCER_REPORTS_PATH = "/producer/reports";
// 報告に答えたあとの「お知らせ」のページ。
export const PRODUCER_REPORT_ANSWERED_PATH = `${PRODUCER_NOTICES_PATH}?result=report_answered`;

export function producerReportPath(reportId: string): string {
  return `${PRODUCER_REPORTS_PATH}/${encodeURIComponent(reportId)}`;
}

export type ProducerMenuKey =
  "notices" | "orders" | "products" | "sales" | "settings";

export const PRODUCER_MENU_ITEMS: readonly {
  key: ProducerMenuKey;
  href: string;
  label: string;
  preparing: boolean;
}[] = [
  {
    key: "notices",
    href: PRODUCER_NOTICES_PATH,
    label: "お知らせ",
    preparing: false,
  },
  {
    key: "orders",
    href: PRODUCER_ORDERS_PATH,
    label: "注文一覧",
    preparing: true,
  },
  {
    key: "products",
    href: PRODUCER_PRODUCTS_PATH,
    label: "商品管理",
    preparing: false,
  },
  {
    key: "sales",
    href: PRODUCER_SALES_PATH,
    label: "売上と入金",
    preparing: true,
  },
  {
    key: "settings",
    href: PRODUCER_SETTINGS_PATH,
    label: "基本設定",
    preparing: false,
  },
];

// メニューに出す名前。準備中の項目には「(仮)」を付ける。
export function producerMenuLabel(item: {
  label: string;
  preparing: boolean;
}): string {
  return item.preparing ? `${item.label}(仮)` : item.label;
}

// 今のページが、メニューのどの項目の中にあるかを返す。森びとの画面でないパスでは null。
// 商品の報告に答えるページは「お知らせ」、商品の登録と編集の画面は「商品管理」、森びとの情報と売上の受け取りは「基本設定」の中にある。
export function producerMenuKeyOf(pathname: string): ProducerMenuKey | null {
  const inside = (base: string) =>
    pathname === base || pathname.startsWith(`${base}/`);
  if (pathname === PRODUCER_NOTICES_PATH || inside(PRODUCER_REPORTS_PATH)) {
    return "notices";
  }
  if (inside(PRODUCER_ORDERS_PATH)) {
    return "orders";
  }
  if (inside(PRODUCER_PRODUCTS_PATH)) {
    return "products";
  }
  if (inside(PRODUCER_SALES_PATH)) {
    return "sales";
  }
  if (
    inside(PRODUCER_SETTINGS_PATH) ||
    inside(PRODUCER_PAYOUT_PATH) ||
    inside(PRODUCER_PROFILE_PATH)
  ) {
    return "settings";
  }
  return null;
}
