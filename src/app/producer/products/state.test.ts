import { describe, expect, it } from "vitest";

import {
  productListPath,
  productOperationMessage,
  readOwnProductsView,
} from "./state";

describe("productListPath", () => {
  it("「公開中」のタブの1ページ目は、URL に何も付けない", () => {
    expect(productListPath(1)).toBe("/producer/products");
    expect(productListPath(1, "published")).toBe("/producer/products");
  });

  it("2ページ目からは、ページの番号を付ける", () => {
    expect(productListPath(3)).toBe("/producer/products?page=3");
  });

  it("「非公開」と「下書き」のタブは、タブとページの番号を付ける", () => {
    expect(productListPath(1, "private")).toBe(
      "/producer/products?view=private",
    );
    expect(productListPath(2, "private")).toBe(
      "/producer/products?view=private&page=2",
    );
    expect(productListPath(1, "draft")).toBe("/producer/products?view=draft");
  });

  it("操作の結果を付ける", () => {
    expect(
      productListPath(2, "published", { result: "private", product: "p-1" }),
    ).toBe("/producer/products?page=2&result=private&product=p-1");
  });
});

describe("readOwnProductsView", () => {
  it("決まりにある値は、そのタブにする", () => {
    expect(readOwnProductsView("private")).toBe("private");
    expect(readOwnProductsView("draft")).toBe("draft");
    expect(readOwnProductsView("published")).toBe("published");
  });

  it("決まりにない値は、「公開中」にする(前の URL の値も含む)", () => {
    for (const value of [undefined, null, "", "archived", "active", 1, ["x"]]) {
      expect(readOwnProductsView(value)).toBe("published");
    }
  });
});

describe("productOperationMessage", () => {
  it("非公開にした結果は、お客さんに表示されないことを伝える", () => {
    expect(productOperationMessage("private", "りんご", 40)).toBe(
      "「りんご」を非公開にしました。お客さんには表示されません。",
    );
  });

  it("タブを移った商品は、名前が分からないため、名前を添えない", () => {
    expect(productOperationMessage("private", null, 40)).toBe(
      "商品を非公開にしました。お客さんには表示されません。",
    );
    expect(productOperationMessage("published", null, 40)).toBe(
      "商品を公開しました。",
    );
  });

  it("販売の停止と再開、一言、削除の結果を伝える", () => {
    expect(productOperationMessage("published", "りんご", 40)).toBe(
      "「りんご」を公開しました。",
    );
    expect(productOperationMessage("stopped", "りんご", 40)).toBe(
      "「りんご」の販売を止めました。お客さんは、この商品を注文できません。",
    );
    expect(productOperationMessage("resumed", "りんご", 40)).toBe(
      "「りんご」の販売を再開しました。",
    );
    expect(productOperationMessage("note_saved", "りんご", 40)).toBe(
      "「りんご」のお客さんへの一言を保存しました。",
    );
    expect(productOperationMessage("note_not_stopped", "りんご", 40)).toBe(
      "「りんご」は販売中です。一言は、販売を止めるときに書いてください。保存していません。",
    );
    expect(productOperationMessage("note_not_stopped", null, 40)).toBe(
      "この商品は販売中です。一言は、販売を止めるときに書いてください。保存していません。",
    );
    expect(productOperationMessage("note_invalid", "りんご", 40)).toBe(
      "お客さんへの一言は、40文字までの1行で入れてください。保存していません。",
    );
    expect(productOperationMessage("deleted", null, 40)).toBe(
      "下書きを削除しました。",
    );
  });

  it("決まりにない結果には、文を出さない", () => {
    for (const result of [undefined, "archived", "saved", ["private"]]) {
      expect(productOperationMessage(result, "りんご", 40)).toBeNull();
    }
  });
});
