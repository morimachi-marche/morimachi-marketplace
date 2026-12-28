import { expect, type Page } from "@playwright/test";

import { createLinkToken } from "@/modules/account/link-token";

import { createTestSupabase } from "./supabase";
import { totpCode } from "./totp";

// E2E テストで、会員がログインし、2段階認証の最初の手段を登録する手順。
// 生産者の役割を持つ会員の画面を確かめるテスト(tests/e2e/producer-*.spec.ts)が使う。

// リンクの値を作る秘密の値。動いているアプリと同じ値を、テストの環境変数で受け取る。
export function linkTokenSecret(): string {
  const secret = process.env.LINK_TOKEN_SECRET;
  if (!secret) {
    throw new Error("環境変数 LINK_TOKEN_SECRET が設定されていません");
  }
  return secret;
}

// 会員のログインのページでログインする。生産者の役割を持つ会員は、2段階目の画面(SCR-025)に移る(FR-147、FR-236)。
// stayOnPage のときは、ログインのページを開き直さず、今のページ(ほかのページから移ってきたログインのページ)で入力する。
// 移ってきたときの戻る先(?next=)を保つためである。
export async function logInAsMember(
  page: Page,
  email: string,
  password: string,
  options: { stayOnPage?: boolean } = {},
): Promise<void> {
  if (!options.stayOnPage) {
    await page.goto("/login");
  }
  await page.getByLabel("メールアドレス").fill(email);
  await page.getByLabel("パスワード").fill(password);
  await page.getByRole("button", { name: "ログインする" }).click();
}

// 手段を登録するためのリンク(FR-247)から、最初の手段を登録して、2段階目を終える。
// 認証アプリの秘密の文字を返す。次のログインで、コードを作るために使う。
export async function enrollFirstFactor(
  page: Page,
  email: string,
): Promise<string> {
  const db = createTestSupabase();
  const { data: target, error: targetError } = await db.rpc(
    "account_find_registration_target",
    { p_email: email },
  );
  if (targetError) {
    throw targetError;
  }
  const { data, error } = await db
    .from("expiring_links")
    .select("id")
    .eq("purpose", "second_factor_enrollment")
    .eq("auth_user_id", target.auth_user_id ?? "")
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
  return secret;
}

// 今のページ(ドキュメント)に印を置く。ルーターの中で移るあいだは印が残り、ページを読み込み直すと消える。
export async function markDocument(page: Page): Promise<void> {
  await page.evaluate(() => {
    (window as { sameDocument?: boolean }).sameDocument = true;
  });
}

// markDocument で置いた印が残っていること(そのあと、ページを読み込み直していないこと)を確かめる。
export async function expectSameDocument(page: Page): Promise<void> {
  expect(
    await page.evaluate(
      () => (window as { sameDocument?: boolean }).sameDocument === true,
    ),
  ).toBe(true);
}

// ページの上の枠の「ログイン」。ログインしていない人にだけ出る(ページが出たあとに、ログインの状態を確かめてから出る)。
export function headerLoginLink(page: Page) {
  return page
    .getByRole("banner")
    .getByRole("link", { name: "ログイン", exact: true });
}

// ページの上の枠のメニューを開き、その中の項目を押す。
export async function clickInSiteMenu(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: "メニュー" }).click();
  await page
    .getByRole("dialog", { name: "メニュー" })
    .getByRole("link", { name, exact: true })
    .click({ timeout: 5_000 });
}

// 森びとの画面の上の枠のメニューを開く(Issue #481)。
export async function openProducerMenu(page: Page) {
  await page.getByRole("button", { name: "メニュー" }).click();
  return page.getByRole("dialog", { name: "森びとのメニュー" });
}

// 森びとの画面の上の枠のメニューを開き、その中の項目を押す。
export async function clickInProducerMenu(
  page: Page,
  name: string,
): Promise<void> {
  const menu = await openProducerMenu(page);
  await menu.getByRole("link", { name, exact: true }).click({ timeout: 5_000 });
}

// 管理者の画面のメニュー(Issue #483)。E2E テストは、パソコンの幅で動かすため、左に常に出るメニューを使う。
export function adminMenu(page: Page) {
  return page.getByRole("navigation", { name: "管理者のメニュー" });
}

// 管理者の画面のメニューの項目を押す。
export async function clickInAdminMenu(
  page: Page,
  name: string,
): Promise<void> {
  await adminMenu(page).getByRole("link", { name, exact: true }).click();
}

// 管理者の「トップページの設定」か「基本設定」のページの、項目の行を押す。行は、項目の名前と説明を持つため、名前だけの文で探す。
export async function clickSettingRow(
  page: Page,
  title: string,
): Promise<void> {
  await page
    .getByRole("main")
    .getByRole("link")
    .filter({ has: page.getByText(title, { exact: true }) })
    .click();
}

// ヘッダーの「ログイン」(ログインしていない人と、ログインの途中の人に出る。先は注文履歴)を押して、ルーターの中で、ログインのページ(ログインの途中の人は、2段階認証の確認)に移る(Issue #284)。
// 画面のスクリプトが動く前に押すと、ブラウザーがページを読み込み直すため、ルーターの中で移ったときの不具合を確かめられない。
// 印が消えていたら(ページを読み込み直していたら)、トップページからやり直す。
export async function openAccountFromHeader(
  page: Page,
  landing: RegExp = /\/login\?next=%2Faccount%2Forders$/,
): Promise<void> {
  await expect(async () => {
    await page.goto("/");
    await markDocument(page);
    await headerLoginLink(page).click();
    await expect(page).toHaveURL(landing, { timeout: 5_000 });
    await expectSameDocument(page);
  }).toPass();
}

// ログインの Cookie を消す操作(退会、招待への同意)のあとに、ヘッダーに「ログイン」が出て、それを押して、ログインのページが出ることを
// 確かめる(Issue #286)。Issue #284 の不具合は、同じページの中で前に開いた結果を、ルーターが使い回して起きた。
// そのため、呼ぶ側は、操作の前に markDocument で印を置き、ログインした状態の注文の履歴をルーターの中で開いておく。
// ここでは、操作の前から一度もページを読み込み直していないこと(印が残っていること)も確かめる。
export async function clickAccountInHeader(
  page: Page,
  landing: RegExp = /\/login\?next=%2Faccount%2Forders$/,
): Promise<void> {
  await headerLoginLink(page).click();
  await expect(page).toHaveURL(landing);
  await expectSameDocument(page);
}
