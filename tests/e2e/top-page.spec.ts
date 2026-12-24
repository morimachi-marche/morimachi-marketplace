import { expect, test } from "@playwright/test";

// トップページ。「新しい商品」の中身は tests/e2e/public-products.spec.ts で、管理者が選ぶセクション(Issue #436)は
// tests/e2e/home-sections.serial.spec.ts で確かめる。
test("トップページが開く", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.ok()).toBe(true);
  await expect(
    page.getByRole("heading", { level: 2, name: "新しい商品" }),
  ).toBeVisible();
});
