import { expect, type Page, test } from "@playwright/test";

import { type Admin, createStaff } from "../support/account-fixtures";
import { enrollFirstFactor, logInAsMember } from "../support/e2e-member";
import {
  addProducerPageArticles,
  createProducer,
  setProducerPage,
} from "../support/producer-fixtures";
import { createTestSupabase, openTestDatabase } from "../support/supabase";

// 管理者が、生産者の詳細(SCR-048)から、生産者のページを公開停止にし、公開停止を解除する流れを、本番と同じビルドで、
// 画面から確かめる(基本設計書の TST-003。FR-300〜FR-307)。
// 管理者は、スタッフで作る(TST-023)。生産者は、別のブラウザーでログインする。
// 管理者だけが変えられること、読める範囲、記録と通知の中身は、pgTAP のテスト
// (supabase/tests/database/producer_page_hides.test.sql)で確かめる。

test.use({ actionTimeout: 10_000 });

const password = "correct-horse-battery";

const hideLink = "ページを公開停止にする";
const unhideLink = "公開停止を解除する";
const hideReason =
  "カバー画像に、ほかの店の写真が使われています。\n差し替えてください。";

// 文で探すときは、表示しているページの main の中だけを探す。Next.js(Cache Components)は、画面の中で移ったときに、
// 前のページを隠したまま残すため、ページ全体から文で探すと、隠れた前のページの文も見つかる。
function visibleMain(page: Page) {
  return page.getByRole("main");
}

// 管理者の入口でログインし、認証要素を登録するためのリンクから最初の認証要素を登録して、2段階目を終える。
async function signInAsAdmin(page: Page, admin: Admin): Promise<void> {
  await page.goto("/admin/login");
  await page.getByLabel("メールアドレス").fill(admin.email);
  await page.getByLabel("パスワード").fill(password);
  await page.getByRole("button", { name: "ログインする" }).click();
  await expect(page).toHaveURL(/\/second-factor$/);
  await enrollFirstFactor(page, admin.email);
  await page.getByRole("link", { name: "サイトに戻る" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

// 生産者が、会員の入口でログインし、認証要素を登録して、生産者の情報の画面を開く。
async function signInAsProducer(page: Page, email: string): Promise<void> {
  await logInAsMember(page, email, password);
  await expect(page).toHaveURL(/\/second-factor(\?|$)/);
  await enrollFirstFactor(page, email);
  await page.goto("/producer/profile");
  await expect(
    page.getByRole("heading", { level: 1, name: "森びとの情報" }),
  ).toBeVisible();
}

test("スタッフが、理由を入れて、生産者のページを公開停止にすると、お客さんには準備中と表示され、生産者には理由が示される。解除すると、公開に戻る(FR-300〜FR-307)", async ({
  page,
  browser,
}) => {
  const db = createTestSupabase();
  const staff = await createStaff(db, { password });
  const producer = await createProducer(db, { password });
  await setProducerPage(producer.producerId, {
    displayName: "公開停止の確かめ農園",
    introduction: "山の上で育てています。",
  });
  await addProducerPageArticles(producer.producerId, [
    { heading: "土へのこだわり", body: "毎年、土を作り直しています。" },
  ]);
  const publicPath = `/producers/${producer.producerId}`;
  const detailPath = `/admin/producers/${producer.producerId}`;

  // お客さん(ログインしていない人)の画面。
  const visitorContext = await browser.newContext();
  const visitor = await visitorContext.newPage();
  await visitor.goto(publicPath);
  await expect(
    visitor.getByRole("heading", { level: 1, name: "公開停止の確かめ農園" }),
  ).toBeVisible();

  const producerContext = await browser.newContext();
  const producerPage = await producerContext.newPage();
  await signInAsProducer(producerPage, producer.email);
  await expect(
    visibleMain(producerPage).getByText("公開中", { exact: true }),
  ).toBeVisible();

  await signInAsAdmin(page, staff);
  await page.goto(detailPath);
  await expect(
    visibleMain(page).getByText("今の状態: 公開停止にしていない"),
  ).toBeVisible();
  await expect(
    visibleMain(page).getByText("公開停止にした記録はありません。"),
  ).toBeVisible();

  // 理由を入れるページを開いただけでは、何も変えない。理由を入れないと、公開停止にできない(FR-300)。
  await page.getByRole("link", { name: hideLink, exact: true }).click();
  await expect(page).toHaveURL(
    new RegExp(`${detailPath}/page-visibility/hide$`),
  );
  await expect(
    page.getByRole("definition").filter({ hasText: producer.email }),
  ).toBeVisible();
  await page.getByRole("button", { name: hideLink, exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "理由を入力してください。" }),
  ).toBeVisible();
  await visitor.reload();
  await expect(
    visitor.getByRole("heading", { level: 1, name: "公開停止の確かめ農園" }),
  ).toBeVisible();

  // 理由を入れて押すと、公開停止になり、記録が、理由と操作した管理者とともに出る(FR-300、FR-307)。
  await page.getByLabel("理由").fill(hideReason);
  await page.getByRole("button", { name: hideLink, exact: true }).click();
  await expect(page).toHaveURL(/\?result=page_hidden$/);
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "森びとのページを公開停止にしました。" }),
  ).toBeVisible();
  const records = visibleMain(page)
    .getByRole("listitem")
    .filter({
      hasText: `操作した管理者: ${staff.email}`,
    });
  await expect(records).toHaveCount(1);
  await expect(records.first()).toContainText("公開停止にした");
  await expect(records.first()).toContainText("差し替えてください。");
  await expect(
    page.getByRole("link", { name: hideLink, exact: true }),
  ).toHaveCount(0);

  // 本人への通知が、1件記録される(FR-302)。
  const hiddenNotifications = await db
    .from("sent_notifications")
    .select("id")
    .eq("kind", "producer_page_hidden")
    .eq("recipient_producer_id", producer.producerId);
  expect(hiddenNotifications.error).toBeNull();
  expect(hiddenNotifications.data).toHaveLength(1);

  // お客さんには、準備中であることと、表記へのリンクだけが見える(FR-301)。
  await visitor.reload();
  await expect(visitor.getByRole("main")).toHaveText(
    "準備中の森びとこの森びとのページは、準備中です。特定商取引法に基づく表記",
  );
  await expect(visitor.locator('meta[property="og:image"]')).toHaveCount(0);

  // 管理者は、公開停止のページの内容を、お客さんと同じ表示で確かめられる。
  await page.getByRole("link", { name: "ページの内容を確かめる" }).click();
  await expect(page).toHaveURL(new RegExp(`${detailPath}/page-preview$`));
  await expect(
    page.getByRole("heading", { level: 1, name: "公開停止の確かめ農園" }),
  ).toBeVisible();
  await expect(page.getByText("このページは、公開停止です。")).toBeVisible();
  await expect(page.getByText("土へのこだわり")).toBeVisible();
  await expect(page.getByRole("button", { name: "シェアする" })).toHaveCount(0);

  // 生産者の情報の画面に、公開停止であることと理由が出る。自分のページへのリンクは出ない(FR-302)。
  await producerPage.reload();
  const notice = producerPage.getByRole("note").filter({
    hasText: "森町マルシェが、あなたのページを公開停止にしています",
  });
  await expect(notice).toBeVisible();
  await expect(notice).toContainText(
    "カバー画像に、ほかの店の写真が使われています。",
  );
  await expect(notice).toContainText("差し替えてください。");
  // 公開停止の基準は、利用規約(販売者向け)にある(FR-302)。
  await expect(
    notice.getByRole("link", { name: "利用規約(販売者向け)" }),
  ).toHaveAttribute("href", "/producer-terms");
  await expect(
    visibleMain(producerPage).getByText("公開停止", { exact: true }),
  ).toBeVisible();
  await expect(
    producerPage.getByRole("link", { name: "自分のページを見る" }),
  ).toHaveCount(0);
  // 公開停止の間は、ページを知らせる「シェアする」を示さない(FR-309)。
  await expect(
    producerPage.getByRole("button", { name: "シェアする" }),
  ).toHaveCount(0);
  // 公開停止の間は、公開の操作を出さず、解除されると公開に戻ることを示す(FR-304、FR-305)。
  await expect(
    producerPage.getByRole("button", { name: "ページを公開する" }),
  ).toHaveCount(0);
  await expect(
    producerPage.getByRole("button", { name: "準備中にする" }),
  ).toHaveCount(0);
  await expect(
    visibleMain(producerPage).getByText(
      "公開停止が解除されると、ページは公開に戻ります。",
    ),
  ).toBeVisible();

  // 公開停止の間も、生産者は、ページの情報を更新できる(FR-303)。保存しても、公開には戻らない(FR-304)。
  await producerPage
    .getByLabel("売っているもの", { exact: true })
    .fill("直した野菜");
  await producerPage
    .getByRole("button", { name: "プロフィールを保存する" })
    .click();
  await expect(
    producerPage.getByRole("status").filter({ hasText: "保存しました" }),
  ).toBeVisible();
  await expect(notice).toBeVisible();
  await visitor.reload();
  await expect(
    visitor.getByRole("heading", { level: 1, name: "準備中の森びと" }),
  ).toBeVisible();

  // 管理者が、理由を入れて解除すると、公開に戻り、公開停止の間に生産者が変えた内容が出る(FR-304、FR-305)。
  await page.goto(detailPath);
  await page.getByRole("link", { name: unhideLink, exact: true }).click();
  await expect(page).toHaveURL(
    new RegExp(`${detailPath}/page-visibility/unhide$`),
  );
  // 解除のページは、どの公開停止を解除するのか(理由)を示す(Issue #490)。
  await expect(
    visibleMain(page)
      .getByRole("definition")
      .filter({ hasText: "カバー画像に、ほかの店の写真が使われています。" }),
  ).toBeVisible();
  await page.getByRole("button", { name: unhideLink, exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "理由を入力してください。" }),
  ).toBeVisible();
  await page.getByLabel("理由").fill("差し替えを確認しました。");
  await page.getByRole("button", { name: unhideLink, exact: true }).click();
  await expect(page).toHaveURL(/\?result=page_unhidden$/);
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "森びとのページの公開停止を解除しました。" }),
  ).toBeVisible();
  await expect(records).toHaveCount(2);
  await expect(records.first()).toContainText("公開停止を解除した");
  await expect(records.first()).toContainText("差し替えを確認しました。");
  await expect(
    visibleMain(page).getByText("今の状態: 公開停止にしていない"),
  ).toBeVisible();

  const unhiddenNotifications = await db
    .from("sent_notifications")
    .select("id")
    .eq("kind", "producer_page_unhidden")
    .eq("recipient_producer_id", producer.producerId);
  expect(unhiddenNotifications.error).toBeNull();
  expect(unhiddenNotifications.data).toHaveLength(1);

  await visitor.reload();
  await expect(
    visitor.getByRole("heading", { level: 1, name: "公開停止の確かめ農園" }),
  ).toBeVisible();
  await expect(visitor.getByText("直した野菜")).toBeVisible();

  await producerPage.goto("/producer/profile");
  await expect(
    producerPage.getByRole("note").filter({
      hasText: "森町マルシェが、あなたのページを公開停止にしています",
    }),
  ).toHaveCount(0);
  await expect(
    producerPage.getByRole("link", { name: "自分のページを見る" }),
  ).toBeVisible();

  await visitorContext.close();
  await producerContext.close();
});

test("解除のページを開いている間に、ほかの管理者が解除して、別の理由でもう一度公開停止にしたときは、解除しない(Issue #490。FR-304)", async ({
  page,
  browser,
}) => {
  const db = createTestSupabase();
  const staff = await createStaff(db, { password });
  const otherStaff = await createStaff(db, { password });
  const producer = await createProducer(db, { password });
  await setProducerPage(producer.producerId, {
    displayName: "解除の確かめ農園",
    introduction: "山の上で育てています。",
  });
  const detailPath = `/admin/producers/${producer.producerId}`;
  const firstReason = "カバー画像に、ほかの店の写真が使われています。";
  const secondReason = "紹介文に、連絡先が書かれています。";

  // 理由を入れて、公開停止にする。
  async function hide(admin: Page, reason: string): Promise<void> {
    await admin.goto(`${detailPath}/page-visibility/hide`);
    await admin.getByLabel("理由").fill(reason);
    await admin.getByRole("button", { name: hideLink, exact: true }).click();
    await expect(admin).toHaveURL(/\?result=page_hidden$/);
  }

  // 管理者 A が公開停止にし、解除のページを開く。ページは、解除する公開停止の理由を示す。
  await signInAsAdmin(page, staff);
  await hide(page, firstReason);
  await page.goto(`${detailPath}/page-visibility/unhide`);
  await expect(
    visibleMain(page).getByRole("definition").filter({ hasText: firstReason }),
  ).toBeVisible();

  // その間に、管理者 B が解除し、別の理由で、もう一度公開停止にする。
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await signInAsAdmin(other, otherStaff);
  await other.goto(`${detailPath}/page-visibility/unhide`);
  await other.getByLabel("理由").fill("差し替えを確認しました。");
  await other.getByRole("button", { name: unhideLink, exact: true }).click();
  await expect(other).toHaveURL(/\?result=page_unhidden$/);
  await hide(other, secondReason);
  await otherContext.close();

  // 管理者 A が、開いたままのページで解除を押しても、見ていない2回目の公開停止は、解除されない。
  await page.getByLabel("理由").fill("差し替えを確認しました。");
  await page.getByRole("button", { name: unhideLink, exact: true }).click();
  await expect(page).toHaveURL(/\?result=page_hide_changed$/);
  await expect(
    page.getByRole("status").filter({
      hasText: "もう一度公開停止になったため、解除していません。",
    }),
  ).toBeVisible();
  // シークレットキーは、ページの情報の表を読めないため、データベースに直接接続して確かめる。
  const sql = openTestDatabase();
  try {
    const [saved] = await sql<{ hidden: boolean; unhidden: number }[]>`
      select
        p.hidden_at is not null as hidden,
        (select count(*)::integer from public.producer_page_hide_records r
         where r.producer_id = p.producer_id and r.action = 'unhidden') as unhidden
      from public.producer_pages p
      where p.producer_id = ${producer.producerId}
    `;
    expect(saved).toEqual({ hidden: true, unhidden: 1 });
  } finally {
    await sql.end();
  }

  // 解除のページを開き直すと、今の公開停止の理由が出て、解除できる。
  await page.getByRole("link", { name: unhideLink, exact: true }).click();
  await expect(page).toHaveURL(
    new RegExp(`${detailPath}/page-visibility/unhide$`),
  );
  await expect(
    visibleMain(page).getByRole("definition").filter({ hasText: secondReason }),
  ).toBeVisible();
  await page.getByLabel("理由").fill("紹介文を確認しました。");
  await page.getByRole("button", { name: unhideLink, exact: true }).click();
  await expect(page).toHaveURL(/\?result=page_unhidden$/);
});

test("役割が外れた生産者と、記録にない生産者では、公開停止にする入口もボタンも出ない(FR-300)", async ({
  page,
}) => {
  const db = createTestSupabase();
  const staff = await createStaff(db, { password });
  const removed = await createProducer(db, { removed: true });
  await signInAsAdmin(page, staff);
  const message =
    "役割が外れた森びとのページは、お客さんが開けないため、公開停止にできません。";

  await page.goto(`/admin/producers/${removed.producerId}`);
  await expect(visibleMain(page).getByText(message)).toBeVisible();
  await expect(
    page.getByRole("link", { name: hideLink, exact: true }),
  ).toHaveCount(0);

  // 理由を入れるページを直接開いても、ボタンは出ない。
  await page.goto(
    `/admin/producers/${removed.producerId}/page-visibility/hide`,
  );
  await expect(
    page.getByRole("alert").filter({ hasText: message }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: hideLink, exact: true }),
  ).toHaveCount(0);

  // 公開停止でないページの、解除するページを直接開いても、ボタンは出ない。
  await page.goto(
    `/admin/producers/${removed.producerId}/page-visibility/unhide`,
  );
  await expect(
    page.getByRole("alert").filter({ hasText: "公開停止ではないため" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: unhideLink, exact: true }),
  ).toHaveCount(0);

  for (const path of ["page-visibility/hide", "page-visibility/unhide"]) {
    await page.goto(
      `/admin/producers/00000000-0000-4000-8000-000000000000/${path}`,
    );
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "この森びとは見つかりません。" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /公開停止/ })).toHaveCount(0);
  }
});

test("ログインしていない人と、生産者の本人は、公開停止に関わる管理者のページを開けず、管理者の入口へ移る(AUTH-008、FR-304)", async ({
  page,
}) => {
  const db = createTestSupabase();
  const producer = await createProducer(db, { password });
  const paths = [
    "page-visibility/hide",
    "page-visibility/unhide",
    "page-preview",
  ].map((path) => `/admin/producers/${producer.producerId}/${path}`);

  for (const path of paths) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/login$/);
  }

  await logInAsMember(page, producer.email, password);
  await expect(page).toHaveURL(/\/second-factor(\?|$)/);
  await enrollFirstFactor(page, producer.email);
  for (const path of paths) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/login$/);
  }
});
