import { describe, expect, it } from "vitest";

import {
  ADMIN_MENU_SETTING_ITEMS,
  ADMIN_MENU_WORK_ITEMS,
  adminMenuKeyOf,
  adminMenuLabel,
  adminMenuShownOn,
} from "./admin-paths";

// 管理者の画面のメニューの項目と、今いる画面の項目の決まりを確かめる(Issue #483。SCR-059)。

describe("管理者のメニューの項目", () => {
  it("毎日の仕事の項目と、設定の項目を、決めた順に並べ、まだ中身のない項目には「(仮)」を付ける", () => {
    expect(ADMIN_MENU_WORK_ITEMS.map(adminMenuLabel)).toEqual([
      "ダッシュボード",
      "森びと管理",
      "商品管理",
      "問い合わせ(仮)",
      "不審請求と返金(仮)",
      "お知らせ(仮)",
    ]);
    expect(ADMIN_MENU_SETTING_ITEMS.map(adminMenuLabel)).toEqual([
      "トップページの設定",
      "基本設定",
    ]);
  });
});

describe("今いる画面の項目", () => {
  it.each([
    ["/admin", "dashboard"],
    ["/admin/producers", "producers"],
    ["/admin/producers/abc/page-visibility/hide", "producers"],
    ["/admin/products", "products"],
    ["/admin/products/abc/preview", "products"],
    ["/admin/inquiries", "inquiries"],
    ["/admin/disputes", "disputes"],
    ["/admin/notices", "notices"],
    ["/admin/home-settings", "homeSettings"],
    ["/admin/home-carousel", "homeSettings"],
    ["/admin/home-carousel/new", "homeSettings"],
    ["/admin/home-sections/abc", "homeSettings"],
    ["/admin/settings", "settings"],
    ["/admin/settings/staff", "settings"],
    ["/admin/settings/measures-page", "settings"],
    ["/admin/shipping-rates", "settings"],
  ])("%s は %s", (pathname, key) => {
    expect(adminMenuKeyOf(pathname)).toBe(key);
  });

  it("ログインのページ、名前の始まりだけが同じパス、管理者の画面でないパスは、どの項目でもない", () => {
    expect(adminMenuKeyOf("/admin/login")).toBeNull();
    expect(adminMenuKeyOf("/admin/products-old")).toBeNull();
    expect(adminMenuKeyOf("/producer")).toBeNull();
    expect(adminMenuKeyOf("/")).toBeNull();
  });
});

describe("メニューを出すページ", () => {
  it("ログインのページには出さず、ほかのページには出す", () => {
    expect(adminMenuShownOn("/admin/login")).toBe(false);
    expect(adminMenuShownOn("/admin")).toBe(true);
    expect(adminMenuShownOn("/admin/settings")).toBe(true);
  });
});
