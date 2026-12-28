// 管理者の画面のメニューの項目と、ページの URL(Issue #483)。
// 画面では、生産者を「森びと」と書く(用語集)。
// 問い合わせ(SCR-051)、不審請求と返金(SCR-053、SCR-054)、お知らせ、措置のページの更新(SCR-056)、スタッフの管理(SCR-057)は、
// それぞれの機能を作る作業で中身を作る。それまでは、名前に「(仮)」を付け、準備中であることを示すページを開く(preparing が true の項目)。

import { HOME_CAROUSEL_PATH } from "./home-carousel/state";
import { HOME_SECTIONS_PATH } from "./home-sections/state";
import { PRODUCERS_PATH } from "./producers/state";
import { ADMIN_PRODUCTS_PATH } from "./products/state";
import { SHIPPING_RATES_ADMIN_PATH } from "./shipping-rates/state";

// ダッシュボード(SCR-046)と、管理者の入口(SCR-044)。src/modules/account の ADMIN_HOME_PATH、ADMIN_LOGIN_PATH と同じ値である。
// ブラウザで動く部品から読むため、ここにも置く(src/modules/account は、サーバーだけで動くコードを含む)。
export const ADMIN_DASHBOARD_PATH = "/admin";
const ADMIN_LOGIN_PAGE_PATH = "/admin/login";
export const ADMIN_INQUIRIES_PATH = "/admin/inquiries";
export const ADMIN_DISPUTES_PATH = "/admin/disputes";
export const ADMIN_NOTICES_PATH = "/admin/notices";
export const ADMIN_HOME_SETTINGS_PATH = "/admin/home-settings";
export const ADMIN_SETTINGS_PATH = "/admin/settings";
// 基本設定の中の、まだ中身のないページ。
export const ADMIN_MEASURES_PAGE_PATH = "/admin/settings/measures-page";
export const ADMIN_STAFF_PATH = "/admin/settings/staff";

export type AdminMenuKey =
  | "dashboard"
  | "producers"
  | "products"
  | "inquiries"
  | "disputes"
  | "notices"
  | "homeSettings"
  | "settings";

export type AdminMenuItem = {
  key: AdminMenuKey;
  href: string;
  label: string;
  preparing: boolean;
};

// 毎日の仕事の項目。
export const ADMIN_MENU_WORK_ITEMS: readonly AdminMenuItem[] = [
  {
    key: "dashboard",
    href: ADMIN_DASHBOARD_PATH,
    label: "ダッシュボード",
    preparing: false,
  },
  {
    key: "producers",
    href: PRODUCERS_PATH,
    label: "森びと管理",
    preparing: false,
  },
  {
    key: "products",
    href: ADMIN_PRODUCTS_PATH,
    label: "商品管理",
    preparing: false,
  },
  {
    key: "inquiries",
    href: ADMIN_INQUIRIES_PATH,
    label: "問い合わせ",
    preparing: true,
  },
  {
    key: "disputes",
    href: ADMIN_DISPUTES_PATH,
    label: "不審請求と返金",
    preparing: true,
  },
  {
    key: "notices",
    href: ADMIN_NOTICES_PATH,
    label: "お知らせ",
    preparing: true,
  },
];

// 一度決めたら、あまり変えないもの。
export const ADMIN_MENU_SETTING_ITEMS: readonly AdminMenuItem[] = [
  {
    key: "homeSettings",
    href: ADMIN_HOME_SETTINGS_PATH,
    label: "トップページの設定",
    preparing: false,
  },
  {
    key: "settings",
    href: ADMIN_SETTINGS_PATH,
    label: "基本設定",
    preparing: false,
  },
];

// メニューとページの題名に出す名前。準備中の項目には「(仮)」を付ける。
export function adminMenuLabel(item: {
  label: string;
  preparing: boolean;
}): string {
  return item.preparing ? `${item.label}(仮)` : item.label;
}

// 今のページが、メニューのどの項目の中にあるかを返す。管理者の画面でないパスと、ログインのページでは null。
// カルーセルとセクションの画面は「トップページの設定」、運賃表の取り込みは「基本設定」の中にある。
export function adminMenuKeyOf(pathname: string): AdminMenuKey | null {
  const inside = (base: string) =>
    pathname === base || pathname.startsWith(`${base}/`);
  if (pathname === ADMIN_DASHBOARD_PATH) {
    return "dashboard";
  }
  if (inside(PRODUCERS_PATH)) {
    return "producers";
  }
  if (inside(ADMIN_PRODUCTS_PATH)) {
    return "products";
  }
  if (inside(ADMIN_INQUIRIES_PATH)) {
    return "inquiries";
  }
  if (inside(ADMIN_DISPUTES_PATH)) {
    return "disputes";
  }
  if (inside(ADMIN_NOTICES_PATH)) {
    return "notices";
  }
  if (
    inside(ADMIN_HOME_SETTINGS_PATH) ||
    inside(HOME_CAROUSEL_PATH) ||
    inside(HOME_SECTIONS_PATH)
  ) {
    return "homeSettings";
  }
  if (inside(ADMIN_SETTINGS_PATH) || inside(SHIPPING_RATES_ADMIN_PATH)) {
    return "settings";
  }
  return null;
}

// メニューを出すページか。ログインのページには、メニューを出さない(ログインしていない人が開くため)。
export function adminMenuShownOn(pathname: string): boolean {
  return pathname !== ADMIN_LOGIN_PAGE_PATH;
}
