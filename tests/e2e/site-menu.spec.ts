import { expect, type Page, test } from "@playwright/test";

import { createMember, uniqueEmail } from "../support/account-fixtures";
import {
  enrollFirstFactor,
  headerLoginLink,
  logInAsMember,
  openProducerMenu,
} from "../support/e2e-member";
import { createProducer } from "../support/producer-fixtures";
import { createTestSupabase } from "../support/supabase";

// ページの上の枠の「ログイン / 新規登録」、メニュー、タブ(基本設計書の SCR-059。Issue #433)を、
// 本番と同じビルドで、画面から確かめる(TST-003)。会員と生産者は、テストの中で、ローカルの Supabase に作る(TST-023)。

const password = "correct-horse-battery";

test.use({ actionTimeout: 10_000 });

function menu(page: Page) {
  return page.getByRole("dialog", { name: "メニュー" });
}

// メニューの項目(リンクとボタン)の名前を、上から順に返す。「閉じる」は除く。
async function menuItems(page: Page): Promise<string[]> {
  return menu(page)
    .getByRole("navigation", { name: "メニューの項目" })
    .locator("a, button")
    .allInnerTexts();
}

// メニューを開く。画面のスクリプトが動く前に押すと開かないため、開くまで押し直す。
async function openMenu(page: Page): Promise<void> {
  await expect(async () => {
    await page.getByRole("button", { name: "メニュー" }).click();
    await expect(menu(page)).toBeVisible({ timeout: 2_000 });
  }).toPass();
}

function tabs(page: Page) {
  return page.getByRole("navigation", { name: "一覧の切り替え" });
}

function headerSignupLink(page: Page) {
  return page
    .getByRole("banner")
    .getByRole("link", { name: "新規登録", exact: true });
}

test("ログインしていない人には、ページの上の枠に「ログイン」と「新規登録」を示し、メニューは、さがす項目だけにする。タブは、トップページ、商品の一覧、森びとの一覧にだけある", async ({
  page,
}) => {
  await page.goto("/");
  await expect(headerLoginLink(page)).toBeVisible();
  await expect(headerSignupLink(page)).toHaveAttribute("href", "/signup");
  await expect(
    tabs(page).getByRole("link", { name: "ホーム" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    tabs(page).getByRole("link", { name: "商品" }),
  ).not.toHaveAttribute("aria-current");
  await expect(
    tabs(page).getByRole("link", { name: "森びと" }),
  ).not.toHaveAttribute("aria-current");

  // メニューには、ログインしている人の項目(注文履歴、ログアウト)を出さない。
  await openMenu(page);
  await expect
    .poll(() => menuItems(page))
    .toEqual(["商品をさがす", "森びとをさがす"]);

  // 「商品をさがす」で商品の一覧に移り、メニューは閉じる。
  await menu(page).getByRole("link", { name: "商品をさがす" }).click();
  await expect(page).toHaveURL(/\/products$/);
  await expect(menu(page)).toBeHidden();
  await expect(tabs(page).getByRole("link", { name: "商品" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  // 「森びとをさがす」で森びとの一覧に移る。タブは「森びと」を選んだ形になる。
  await openMenu(page);
  await menu(page).getByRole("link", { name: "森びとをさがす" }).click();
  await expect(page).toHaveURL(/\/producers$/);
  await expect(menu(page)).toBeHidden();
  await expect(
    tabs(page).getByRole("link", { name: "森びと" }),
  ).toHaveAttribute("aria-current", "page");

  // Esc で閉じられる。
  await openMenu(page);
  await page.keyboard.press("Escape");
  await expect(menu(page)).toBeHidden();

  // タブの「ホーム」でトップページに戻れる。
  await tabs(page).getByRole("link", { name: "ホーム" }).click();
  await expect(page).toHaveURL(/\/$/);

  // 「新規登録」で会員の登録に移る。会員の登録には、タブを置かない。メニューは、どのページにもある。
  await headerSignupLink(page).click();
  await expect(page).toHaveURL(/\/signup$/);
  await expect(tabs(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "メニュー" })).toBeVisible();

  // 「ログイン」でログインのページに移る。
  await headerLoginLink(page).click();
  await expect(page).toHaveURL(/\/login\?next=%2Faccount%2Forders$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "ログイン" }),
  ).toBeVisible();
});

test("会員には、「ログイン」と「新規登録」を示さず、メニューに、注文履歴、さがす項目、ログアウトの順に示す。ログアウトすると、ログインしていない人の表示に戻る", async ({
  page,
}) => {
  const member = await createMember(createTestSupabase(), {
    email: uniqueEmail(),
    password,
  });
  await page.goto("/");
  await expect(headerLoginLink(page)).toBeVisible();
  await logInAsMember(page, member.email, password);
  await expect(page).toHaveURL(/\/account\/orders$/);

  await page.goto("/");
  await openMenu(page);
  // 森びとの役割のない会員には、森びとの画面を示さない。送り先の住所は、メニューに置かない。
  await expect
    .poll(() => menuItems(page))
    .toEqual(["注文履歴", "商品をさがす", "森びとをさがす", "ログアウト"]);
  await expect(headerLoginLink(page)).toHaveCount(0);
  await expect(headerSignupLink(page)).toHaveCount(0);

  await menu(page).getByRole("link", { name: "注文履歴" }).click();
  await expect(page).toHaveURL(/\/account\/orders$/);
  await expect(menu(page)).toBeHidden();
  await expect(
    page.getByRole("heading", { level: 1, name: "注文履歴" }),
  ).toBeVisible();

  // ログアウトすると、トップページに移り、「ログイン」が出て、メニューは、さがす項目だけに戻る。
  await openMenu(page);
  await menu(page).getByRole("button", { name: "ログアウト" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(menu(page)).toBeHidden();
  await expect(headerLoginLink(page)).toBeVisible();
  await openMenu(page);
  await expect
    .poll(() => menuItems(page))
    .toEqual(["商品をさがす", "森びとをさがす"]);
  // ログアウトのあとに「ログイン」を押すと、ログインしていたときの注文履歴ではなく、ログインのページが出る。
  await page.keyboard.press("Escape");
  await headerLoginLink(page).click();
  await expect(page).toHaveURL(/\/login\?next=%2Faccount%2Forders$/);
});

test("森びとには、メニューのいちばん上に、森びとの画面を示す(FR-148)。森びとの画面には、森びとのメニューがあり、「購入者の画面へ」で購入者の画面に戻れる", async ({
  page,
}) => {
  const producer = await createProducer(createTestSupabase(), { password });
  await logInAsMember(page, producer.email, password);
  await expect(page).toHaveURL(/\/second-factor(\?|$)/);
  await enrollFirstFactor(page, producer.email);

  await page.goto("/");
  await openMenu(page);
  await expect
    .poll(() => menuItems(page))
    .toEqual([
      "森びとの画面",
      "注文履歴",
      "商品をさがす",
      "森びとをさがす",
      "ログアウト",
    ]);
  await menu(page).getByRole("link", { name: "森びとの画面" }).click();
  await expect(page).toHaveURL(/\/producer$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "お知らせ" }),
  ).toBeVisible();

  // 森びとの画面には、タブを置かない。メニューは、森びとのメニューで、購入者の画面のさがす項目を置かない(Issue #481)。
  await expect(tabs(page)).toHaveCount(0);
  const producerMenu = await openProducerMenu(page);
  await expect(
    producerMenu.getByRole("link", { name: "商品をさがす" }),
  ).toHaveCount(0);
  // 「購入者の画面へ」で、購入者の画面のトップページに移り、購入者の画面のメニューから、商品の一覧に移れる。
  await producerMenu.getByRole("link", { name: "購入者の画面へ" }).click();
  await expect(page).toHaveURL(/\/$/);
  await openMenu(page);
  await menu(page).getByRole("link", { name: "商品をさがす" }).click();
  await expect(page).toHaveURL(/\/products$/);
});
