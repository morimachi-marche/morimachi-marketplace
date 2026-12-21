import { describe, expect, it } from "vitest";

import { productListPath } from "./state";

describe("productListPath", () => {
  it("ふだんの表示の1ページ目は、URL に何も付けない", () => {
    expect(productListPath(1)).toBe("/producer/products");
  });

  it("2ページ目からは、ページの番号を付ける", () => {
    expect(productListPath(3)).toBe("/producer/products?page=3");
  });

  it("保管中の表示は、表示とページの番号を付ける", () => {
    expect(productListPath(1, "archived")).toBe(
      "/producer/products?view=archived",
    );
    expect(productListPath(2, "archived")).toBe(
      "/producer/products?view=archived&page=2",
    );
  });

  it("操作の結果を付ける", () => {
    expect(
      productListPath(2, "active", { result: "archived", product: "p-1" }),
    ).toBe("/producer/products?page=2&result=archived&product=p-1");
  });
});
