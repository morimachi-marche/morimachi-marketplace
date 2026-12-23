import { expect, type Page, test } from "@playwright/test";

import { createMember, uniqueEmail } from "../support/account-fixtures";
import { enrollFirstFactor, logInAsMember } from "../support/e2e-member";
import { createProducer } from "../support/producer-fixtures";
import { createTestSupabase } from "../support/supabase";

// ページの上の枠のタブとメニュー(基本設計書の SCR-059。Issue #433)を、本番と同じビルドで、画面から確かめる(TST-003)。
// 会員と生産者は、テストの中で、ローカルの Supabase に作る(TST-023)。

const password = "correct-horse-battery";

test.use({ actionTimeout: 10_000 });

function menu(page: Page) {
  return page.getByRole("dialog", { name: "メニュー" });
}

// メニューを開き、ログインの状態を確かめ終えるまで待つ。
// 画面のスクリプトが動く前に押すと開かないため、開くまで押し直す。
async function openMenu(page: Page): Promise<void> {
  await expect(async () => {
    await page.getByRole("button", { name: "メニュー" }).click();
    await expect(menu(page)).toBeVisible({ timeout: 2_000 });
  }).toPass();
  await expect(menu(page).getByRole("status")).toHaveCount(0);
}

function tabs(page: Page) {
  return page.getByRole("navigation", { name: "一覧の切り替え" });
}

test("ログインしていない人は、メニューから、ログイン、新規登録、商品の一覧に移れる。タブは、トップページと商品の一覧にだけある", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    tabs(page).getByRole("link", { name: "ホーム" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    tabs(page).getByRole("link", { name: "商品" }),
  ).not.toHaveAttribute("aria-current");

  await openMenu(page);
  await expect(
    menu(page).getByRole("link", { name: "ログイン" }),
  ).toHaveAttribute("href", "/login");
  await expect(
    menu(page).getByRole("link", { name: "新規登録" }),
  ).toHaveAttribute("href", "/signup");
  // ログインしている人の項目は出ない。
  await expect(
    menu(page).getByRole("link", { name: "注文の履歴" }),
  ).toHaveCount(0);
  await expect(
    menu(page).getByRole("button", { name: "ログアウト" }),
  ).toHaveCount(0);

  // 「商品をさがす」で商品の一覧に移り、メニューは閉じる。
  await menu(page).getByRole("link", { name: "商品をさがす" }).click();
  await expect(page).toHaveURL(/\/products$/);
  await expect(menu(page)).toBeHidden();
  await expect(tabs(page).getByRole("link", { name: "商品" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  // タブの「ホーム」でトップページに戻れる。
  await tabs(page).getByRole("link", { name: "ホーム" }).click();
  await expect(page).toHaveURL(/\/$/);

  // ログインのページには、タブを置かない。メニューは、どのページにもある。
  await openMenu(page);
  await menu(page).getByRole("link", { name: "ログイン" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "ログイン" }),
  ).toBeVisible();
  await expect(tabs(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "メニュー" })).toBeVisible();

  // Esc で閉じられる。
  await openMenu(page);
  await page.keyboard.press("Escape");
  await expect(menu(page)).toBeHidden();
});

test("会員には、メニューに、注文の履歴、送り先の住所、ログアウトを示す。ログアウトすると、ログインと新規登録に戻る", async ({
  page,
}) => {
  const member = await createMember(createTestSupabase(), {
    email: uniqueEmail(),
    password,
  });
  await logInAsMember(page, member.email, password);
  await expect(page).toHaveURL(/\/account\/orders$/);

  await page.goto("/");
  await openMenu(page);
  await expect(
    menu(page).getByRole("link", { name: "注文の履歴" }),
  ).toHaveAttribute("href", "/account/orders");
  await expect(
    menu(page).getByRole("link", { name: "送り先の住所" }),
  ).toHaveAttribute("href", "/account/addresses");
  // 森びとの役割のない会員には、森びとの画面を示さない。ログインと新規登録も示さない。
  await expect(
    menu(page).getByRole("link", { name: "森びとの画面" }),
  ).toHaveCount(0);
  await expect(menu(page).getByRole("link", { name: "ログイン" })).toHaveCount(
    0,
  );
  await expect(menu(page).getByRole("link", { name: "新規登録" })).toHaveCount(
    0,
  );

  await menu(page).getByRole("link", { name: "送り先の住所" }).click();
  await expect(page).toHaveURL(/\/account\/addresses$/);
  await expect(menu(page)).toBeHidden();

  // ログアウトすると、トップページに移り、メニューは、ログインしていない人の項目に戻る。
  await openMenu(page);
  await menu(page).getByRole("button", { name: "ログアウト" }).click();
  await expect(page).toHaveURL(/\/$/);
  await openMenu(page);
  await expect(
    menu(page).getByRole("link", { name: "ログイン" }),
  ).toBeVisible();
  await expect(
    menu(page).getByRole("link", { name: "注文の履歴" }),
  ).toHaveCount(0);
});

test("森びとには、メニューに、森びとの画面も示す(FR-148)。森びとの画面にも、メニューがある", async ({
  page,
}) => {
  const producer = await createProducer(createTestSupabase(), { password });
  await logInAsMember(page, producer.email, password);
  await expect(page).toHaveURL(/\/second-factor(\?|$)/);
  await enrollFirstFactor(page, producer.email);

  await page.goto("/");
  await openMenu(page);
  await expect(
    menu(page).getByRole("link", { name: "注文の履歴" }),
  ).toBeVisible();
  await menu(page).getByRole("link", { name: "森びとの画面" }).click();
  await expect(page).toHaveURL(/\/producer$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "森びとの画面" }),
  ).toBeVisible();

  // 森びとの画面には、タブを置かない。メニューから、商品の一覧に移れる。
  await expect(tabs(page)).toHaveCount(0);
  await openMenu(page);
  await menu(page).getByRole("link", { name: "商品をさがす" }).click();
  await expect(page).toHaveURL(/\/products$/);
});
