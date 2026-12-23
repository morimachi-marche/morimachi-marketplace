import { expect, test } from "@playwright/test";

// トップページ。今は、「新しい商品」だけを置く(Issue #432)。商品の中身は、tests/e2e/public-products.spec.ts で確かめる。
test("トップページが開く", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.ok()).toBe(true);
  await expect(
    page.getByRole("heading", { level: 2, name: "新しい商品" }),
  ).toBeVisible();
});
