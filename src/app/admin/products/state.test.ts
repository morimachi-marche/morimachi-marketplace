import { describe, expect, it } from "vitest";

import {
  ADMIN_EDITED_PRODUCTS_PATH,
  ADMIN_PRODUCT_CHECK_RESULTS,
  ADMIN_REPORTED_PRODUCTS_PATH,
  ADMIN_UNCHECKED_PRODUCTS_PATH,
  adminProductAddHidePath,
  adminProductCheckMessage,
  adminProductHidePath,
  adminProductPath,
  adminProductPreviewPath,
  adminProductsPath,
  adminProductUnhidePath,
  productIdFromSearchInput,
  readAdminProductsFilter,
} from "./state";

// 管理者の「商品」のページ(SCR-049)の、道と、さがす欄に貼られた商品ページのアドレスの読み取り。

const PRODUCT_ID = "50000000-0000-4000-8000-00000000000a";
const PRODUCER_ID = "30000000-0000-4000-8000-000000000001";
const HIDE_RECORD_ID = "70000000-0000-4000-8000-000000000001";

describe("adminProductsPath", () => {
  it("何も渡さないときは、一覧の道を返す", () => {
    expect(adminProductsPath()).toBe("/admin/products");
    expect(adminProductsPath({ keyword: "", page: 1 })).toBe("/admin/products");
  });

  it("さがす言葉、森びと、2ページ目からのページの番号を、道に入れる", () => {
    expect(
      adminProductsPath({
        keyword: "りんご 5kg",
        producerId: PRODUCER_ID,
        page: 3,
      }),
    ).toBe(
      `/admin/products?q=${encodeURIComponent("りんご")}+5kg&producer=${PRODUCER_ID}&page=3`,
    );
    expect(adminProductsPath({ page: 2 })).toBe("/admin/products?page=2");
  });
});

describe("商品ごとの道", () => {
  it("詳細、内容の確かめ、公開停止にするページ、公開停止を追加するページ、1件を解除するページの道を返す", () => {
    expect(adminProductPath(PRODUCT_ID)).toBe(`/admin/products/${PRODUCT_ID}`);
    expect(adminProductPreviewPath(PRODUCT_ID)).toBe(
      `/admin/products/${PRODUCT_ID}/preview`,
    );
    expect(adminProductHidePath(PRODUCT_ID)).toBe(
      `/admin/products/${PRODUCT_ID}/visibility/hide`,
    );
    expect(adminProductAddHidePath(PRODUCT_ID)).toBe(
      `/admin/products/${PRODUCT_ID}/visibility/add`,
    );
    // 解除するページは、解除する公開停止の記録の id を、アドレスに入れる(解除は、1件ずつ行う)。
    expect(adminProductUnhidePath(PRODUCT_ID, HIDE_RECORD_ID)).toBe(
      `/admin/products/${PRODUCT_ID}/visibility/unhide?hide=${HIDE_RECORD_ID}`,
    );
  });
});

describe("productIdFromSearchInput", () => {
  it.each([
    [`https://morimachi-marche.com/products/${PRODUCT_ID}`],
    [`http://localhost:3000/products/${PRODUCT_ID}`],
    [`/products/${PRODUCT_ID}`],
    [`  https://morimachi-marche.com/products/${PRODUCT_ID}  `],
    [`https://morimachi-marche.com/products/${PRODUCT_ID}?utm_source=line`],
    [`https://morimachi-marche.com/products/${PRODUCT_ID}#shipping`],
    [`https://morimachi-marche.com/products/${PRODUCT_ID}/`],
    [PRODUCT_ID],
    [PRODUCT_ID.toUpperCase()],
  ])(
    "商品ページのアドレスと、商品の id(%s)から、商品の id を小文字で返す",
    (input) => {
      expect(productIdFromSearchInput(input)).toBe(PRODUCT_ID);
    },
  );

  it.each([
    [""],
    ["りんご"],
    ["りんご 5kg"],
    [`${PRODUCT_ID} りんご`],
    [`https://morimachi-marche.com/producers/${PRODUCT_ID}`],
    ["https://morimachi-marche.com/products/not-a-uuid"],
    [`https://morimachi-marche.com/products/${PRODUCT_ID}x`],
    [`${PRODUCT_ID.slice(0, -1)}`],
  ])(
    "商品の名前の言葉など、アドレスでも id でもない値(%s)には、null を返す",
    (input) => {
      expect(productIdFromSearchInput(input)).toBeNull();
    },
  );
});

describe("ダッシュボードの件数から開く道", () => {
  it("「商品管理」のページを、件数に入っている商品だけを並べる形で開く", () => {
    expect(ADMIN_UNCHECKED_PRODUCTS_PATH).toBe(
      "/admin/products?filter=unchecked",
    );
    expect(ADMIN_EDITED_PRODUCTS_PATH).toBe("/admin/products?filter=edited");
    expect(ADMIN_REPORTED_PRODUCTS_PATH).toBe(
      "/admin/products?filter=reported",
    );
  });

  it("知っている絞り込みだけを読み、ほかの値、並び、値がないときは、null を返す", () => {
    expect(readAdminProductsFilter("unchecked")).toBe("unchecked");
    expect(readAdminProductsFilter("edited")).toBe("edited");
    expect(readAdminProductsFilter("reported")).toBe("reported");
    expect(readAdminProductsFilter("payments_stopped")).toBeNull();
    expect(readAdminProductsFilter(["edited"])).toBeNull();
    expect(readAdminProductsFilter(undefined)).toBeNull();
  });
});

describe("adminProductCheckMessage", () => {
  it("確認と、気づいた点の操作の結果を、文にする", () => {
    expect(adminProductCheckMessage("checked")).toBe(
      ADMIN_PRODUCT_CHECK_RESULTS.checked,
    );
    expect(adminProductCheckMessage("note_closed")).toBe(
      ADMIN_PRODUCT_CHECK_RESULTS.note_closed,
    );
  });

  it("知らない値、並び、値がないときは、null を返す", () => {
    expect(adminProductCheckMessage("hidden")).toBeNull();
    expect(adminProductCheckMessage("toString")).toBeNull();
    expect(adminProductCheckMessage(["checked"])).toBeNull();
    expect(adminProductCheckMessage(undefined)).toBeNull();
  });
});
