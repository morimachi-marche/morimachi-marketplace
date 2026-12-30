import { describe, expect, test } from "vitest";

import {
  PRODUCER_MENU_ITEMS,
  producerMenuKeyOf,
  producerMenuLabel,
  producerReportPath,
} from "./producer-paths";

describe("森びとの画面のメニュー", () => {
  test("項目は、お知らせ、注文一覧、商品管理、売上と入金、基本設定の順に並ぶ", () => {
    expect(PRODUCER_MENU_ITEMS.map(producerMenuLabel)).toEqual([
      "お知らせ",
      "注文一覧(仮)",
      "商品管理",
      "売上と入金(仮)",
      "基本設定",
    ]);
  });

  test.each([
    ["/producer", "notices"],
    [producerReportPath("abc"), "notices"],
    ["/producer/orders", "orders"],
    ["/producer/products", "products"],
    ["/producer/products/new", "products"],
    ["/producer/products/abc/published", "products"],
    ["/producer/sales", "sales"],
    ["/producer/settings", "settings"],
    ["/producer/payout", "settings"],
    ["/producer/profile", "settings"],
    ["/producer/profile/articles/new", "settings"],
  ])("%s は、メニューの %s の中にある", (pathname, key) => {
    expect(producerMenuKeyOf(pathname)).toBe(key);
  });

  test("森びとの画面でないパスと、名前が似ているだけのパスは、どの項目にも入れない", () => {
    expect(producerMenuKeyOf("/")).toBeNull();
    expect(producerMenuKeyOf("/producers")).toBeNull();
    expect(producerMenuKeyOf("/producer/productsx")).toBeNull();
    expect(producerMenuKeyOf("/producer/reportsx")).toBeNull();
  });
});
