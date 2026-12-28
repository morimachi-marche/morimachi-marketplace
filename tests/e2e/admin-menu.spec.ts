import { expect, type Page, test } from "@playwright/test";

import { createLinkToken } from "@/modules/account/link-token";

import { createStaff } from "../support/account-fixtures";
import {
  adminMenu,
  clickInAdminMenu,
  clickSettingRow,
} from "../support/e2e-member";
import { createTestSupabase } from "../support/supabase";
import { totpCode } from "../support/totp";

// 管理者の画面のメニューと、ダッシュボード、設定のページ、準備中のページ(Issue #483。SCR-046、SCR-059)を、
// 本番と同じビルドで、画面から確かめる(基本設計書の TST-003)。
// 管理者は、スタッフで作る。オーナーは1人だけのため、ほかのテストと同時に動くテストでは作らない(TST-023)。
// 2段階目は、最初の手段を登録して終える(tests/e2e/second-factor.spec.ts と同じ手順)。

const password = "correct-horse-battery";

test.use({ actionTimeout: 10_000 });

function linkTokenSecret(): string {
  const secret = process.env.LINK_TOKEN_SECRET;
  if (!secret) {
    throw new Error("環境変数 LINK_TOKEN_SECRET が設定されていません");
  }
  return secret;
}

// スタッフを作り、管理者の入口でログインし、手段を登録するためのリンクから最初の手段を登録して、2段階目を終える。
// 終えたあとは、ダッシュボード(SCR-046)にいる。
async function signInAsStaff(page: Page): Promise<void> {
  const db = createTestSupabase();
  const staff = await createStaff(db, { password });
  await page.goto("/admin/login");
  await page.getByLabel("メールアドレス").fill(staff.email);
  await page.getByLabel("パスワード").fill(password);
  await page.getByRole("button", { name: "ログインする" }).click();
  await expect(page).toHaveURL(/\/second-factor$/);

  const { data, error } = await db
    .from("expiring_links")
    .select("id")
    .eq("purpose", "second_factor_enrollment")
    .eq("auth_user_id", staff.authUserId)
    .is("used_at", null)
    .is("revoked_at", null)
    .single();
  if (error) {
    throw error;
  }
  await page.goto(
    `/second-factor/methods?token=${createLinkToken(linkTokenSecret(), data.id)}`,
  );
  await page.getByRole("button", { name: "登録を始める" }).click();
  const secret = (await page.locator("code").textContent())?.trim() ?? "";
  await page
    .getByLabel("認証アプリに表示された6桁のコード")
    .fill(totpCode(secret));
  await page.getByRole("button", { name: "登録する" }).click();
  await expect(page).toHaveURL(/\/second-factor\/methods$/);
  await page.getByRole("link", { name: "サイトに戻る" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

// 今見えているページの中身。ページを移った直後は、前のページが、見えない形でページの中に残ることがあるため、
// 文で探すときは、見えている main の中だけを探す。
function visibleMain(page: Page) {
  return page.getByRole("main");
}

const MENU_ITEMS = [
  "ダッシュボード",
  "森びと管理",
  "商品管理",
  "問い合わせ(仮)",
  "不審請求と返金(仮)",
  "お知らせ(仮)",
  "トップページの設定",
  "基本設定",
  "サイトを見る",
];

test("パソコンの幅では、メニューが左に常に出て、今いる画面の項目が分かり、設定のページと準備中のページを開ける", async ({
  page,
}) => {
  await signInAsStaff(page);

  // ダッシュボード。対応が必要なものを、種類ごとの行で示す。上の枠に、メニューのボタンは出ない。
  // 件数は、ほかのテストの記録で変わるため、ここでは確かめない(tests/e2e/producer-detail.serial.spec.ts で確かめる)。
  await expect(
    page.getByRole("heading", { level: 1, name: "ダッシュボード" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "対応が必要なもの" }),
  ).toBeVisible();
  await expect(
    visibleMain(page)
      .getByRole("list", { name: "対応が必要なものの種類" })
      .getByRole("link", {
        name: /Stripe が支払いの受け付けを止めている森びと/,
      }),
  ).toBeVisible();
  await expect(
    page.getByRole("banner").getByText("管理者の画面"),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "メニュー" })).toHaveCount(0);

  // メニューの項目と順。森びとの画面と購入者の画面へ切り替える項目はない。
  const menu = adminMenu(page);
  await expect(menu.getByRole("link")).toHaveText(MENU_ITEMS);
  await expect(menu.getByRole("button", { name: "ログアウト" })).toBeVisible();
  await expect(
    menu.getByRole("link", { name: "ダッシュボード" }),
  ).toHaveAttribute("aria-current", "page");

  // 「サイトを見る」は、新しいタブで、トップページを開く。
  const siteLink = menu.getByRole("link", { name: "サイトを見る" });
  await expect(siteLink).toHaveAttribute("href", "/");
  await expect(siteLink).toHaveAttribute("target", "_blank");

  // 準備中のページ。
  for (const name of ["問い合わせ(仮)", "不審請求と返金(仮)", "お知らせ(仮)"]) {
    await clickInAdminMenu(page, name);
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(
      visibleMain(page).getByText("この画面は、準備中です。"),
    ).toBeVisible();
    await expect(menu.getByRole("link", { name, exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
  }

  // トップページの設定。カルーセルとセクションの画面でも、「トップページの設定」を示し、戻れる。
  await clickInAdminMenu(page, "トップページの設定");
  await expect(page).toHaveURL(/\/admin\/home-settings$/);
  const homeRows = page.getByRole("list", { name: "トップページの設定の項目" });
  await expect(homeRows.getByRole("listitem")).toHaveCount(2);
  for (const [row, path] of [
    ["カルーセル", /\/admin\/home-carousel$/],
    ["セクション", /\/admin\/home-sections$/],
  ] as const) {
    await clickSettingRow(page, row);
    await expect(page).toHaveURL(path);
    await expect(
      menu.getByRole("link", { name: "トップページの設定" }),
    ).toHaveAttribute("aria-current", "page");
    await page.getByRole("link", { name: "トップページの設定に戻る" }).click();
    await expect(page).toHaveURL(/\/admin\/home-settings$/);
  }

  // 基本設定。運賃表の取り込みでも、「基本設定」を示し、戻れる。「(仮)」の項目は、準備中と示す。
  await clickInAdminMenu(page, "基本設定");
  await expect(page).toHaveURL(/\/admin\/settings$/);
  const rows = page.getByRole("list", { name: "基本設定の項目" });
  await expect(rows.getByRole("listitem")).toHaveCount(4);
  await clickSettingRow(page, "運賃表の取り込み");
  await expect(page).toHaveURL(/\/admin\/shipping-rates$/);
  await expect(menu.getByRole("link", { name: "基本設定" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await page.getByRole("link", { name: "基本設定に戻る" }).click();
  for (const row of ["措置のページの更新(仮)", "スタッフの管理(仮)"]) {
    await clickSettingRow(page, row);
    await expect(
      page.getByRole("heading", { level: 1, name: row }),
    ).toBeVisible();
    await expect(
      visibleMain(page).getByText("この画面は、準備中です。"),
    ).toBeVisible();
    await page.getByRole("link", { name: "基本設定に戻る" }).click();
    await expect(page).toHaveURL(/\/admin\/settings$/);
  }

  // 森びと管理と商品管理。「管理者の画面に戻る」は、どのページにもない。
  await clickInAdminMenu(page, "森びと管理");
  await expect(
    page.getByRole("heading", { level: 1, name: "森びと管理" }),
  ).toBeVisible();
  await expect(page.getByText("管理者の画面に戻る")).toHaveCount(0);
  await clickInAdminMenu(page, "商品管理");
  await expect(
    page.getByRole("heading", { level: 1, name: "商品管理" }),
  ).toBeVisible();
  await expect(page.getByText("管理者の画面に戻る")).toHaveCount(0);

  // メニューの「ログアウト」で、ログアウトでき、管理者の入口に移る。入口には、メニューを出さない。
  await menu.getByRole("button", { name: "ログアウト" }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(adminMenu(page)).toHaveCount(0);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test("スマートフォンの幅では、左のメニューを出さず、上の枠のボタンからメニューを開いて、移り、ログアウトできる", async ({
  page,
}) => {
  await signInAsStaff(page);
  await page.setViewportSize({ width: 390, height: 780 });

  await expect(adminMenu(page)).toBeHidden();
  await page.getByRole("button", { name: "メニュー" }).click();
  const panel = page.getByRole("dialog", { name: "管理者のメニュー" });
  await expect(panel.getByRole("link")).toHaveText(MENU_ITEMS);
  await expect(
    panel.getByRole("link", { name: "ダッシュボード" }),
  ).toHaveAttribute("aria-current", "page");

  // 項目を押すと、移り、メニューは閉じる。
  await panel.getByRole("link", { name: "基本設定", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/settings$/);
  await expect(panel).toBeHidden();

  // メニューの「ログアウト」で、ログアウトでき、管理者の入口に移る。
  await page.getByRole("button", { name: "メニュー" }).click();
  await panel.getByRole("button", { name: "ログアウト" }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(page.getByRole("button", { name: "メニュー" })).toHaveCount(0);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
});
