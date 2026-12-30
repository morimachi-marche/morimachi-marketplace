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

// 森びとの詳細の入口(リンク)と、理由を入れるページのボタンは、言葉を分けてある(入口を押しただけでは、変わらないことが分かるように)。
const hideLink = "公開停止にする手続きに進む";
const hideButton = "ページを公開停止にする";
const addLink = "公開停止を追加する手続きに進む";
const addButton = "公開停止を追加する";
const unhideLink = "解除の手続きに進む";
const unhideButton = "この公開停止を解除する";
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
  await expect(
    page.getByRole("definition").filter({ hasText: "公開停止の確かめ農園" }),
  ).toBeVisible();
  await page.getByRole("button", { name: hideButton, exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "理由を入力してください。" }),
  ).toBeVisible();
  await visitor.reload();
  await expect(
    visitor.getByRole("heading", { level: 1, name: "公開停止の確かめ農園" }),
  ).toBeVisible();

  // 理由を入れて押すと、公開停止になり、記録が、理由と操作した管理者とともに出る(FR-300、FR-307)。
  await page.getByLabel("理由").fill(hideReason);
  await page.getByRole("button", { name: hideButton, exact: true }).click();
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
  await expect(records.first()).toContainText("公開停止にした(解除していない)");
  await expect(records.first()).toContainText("差し替えてください。");
  // 解除していない公開停止が、日時と理由とともに、1件出る。
  await expect(
    visibleMain(page).getByText("今の状態: 公開停止(解除していないものが1件)"),
  ).toBeVisible();
  await expect(
    visibleMain(page)
      .getByRole("list", { name: "解除していない公開停止" })
      .getByRole("listitem"),
  ).toHaveCount(1);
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

  // この画面は、保存と報告のボタンが分かれている。保存しただけでは、報告にならない。
  // 修正を報告すると、案内の、その理由の下に、報告したことが出る(FR-355)。
  await expect(notice).not.toContainText("修正を報告しました(");
  const reportButton = notice.getByRole("button", { name: "修正を報告する" });
  const reportGuide = "下の「修正を報告する」を押してください。";
  await expect(notice).toContainText(reportGuide);
  await reportButton.click();
  await expect(producerPage).toHaveURL(/\?result=page_fix_reported$/);
  await expect(notice).toContainText(
    "森町マルシェに修正を報告しました。確認をお待ちください。",
  );
  await expect(notice).toContainText("修正を報告しました(");
  // 報告が済んだあとは、まだ報告していないように見えないよう、報告のボタンと、報告を求める文を出さない。
  await expect(reportButton).toHaveCount(0);
  await expect(notice).not.toContainText(reportGuide);

  // 「森びと管理」の一覧に、「ページを公開停止中」の札と、修正の報告があることが出る。
  await page.goto("/admin/producers");
  const producerItem = visibleMain(page)
    .getByRole("listitem")
    .filter({ hasText: producer.email });
  await expect(producerItem).toContainText("ページを公開停止中");
  await expect(producerItem).toContainText("修正の報告があります");

  // 管理者は、まだ解除できないときに、修正が済んでいないことを伝える(FR-356)。
  await page.goto(detailPath);
  const openHide = visibleMain(page)
    .getByRole("list", { name: "解除していない公開停止" })
    .getByRole("listitem");
  await expect(openHide).toContainText("修正の報告があります");
  await page
    .getByRole("link", {
      name: "修正が済んでいないことを伝える手続きに進む",
      exact: true,
    })
    .click();
  await expect(page).toHaveURL(
    new RegExp(
      `${detailPath}/page-visibility/unresolved\\?hide=[0-9a-f-]{36}$`,
    ),
  );
  const unresolvedBody = "紹介文の写真が、まだ前のままです。";
  await page.getByLabel("まだ済んでいない点").fill(unresolvedBody);
  await page
    .getByRole("button", {
      name: "修正が済んでいないことを伝える",
      exact: true,
    })
    .click();
  await expect(page).toHaveURL(/\?result=page_unresolved_sent$/);
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "修正が済んでいないことを、森びとに伝えました。" }),
  ).toBeVisible();
  await expect(openHide).toContainText(unresolvedBody);
  await expect(openHide).not.toContainText("修正の報告があります");
  const unresolvedNotifications = await db
    .from("sent_notifications")
    .select("id")
    .eq("kind", "producer_page_hide_unresolved")
    .eq("recipient_producer_id", producer.producerId);
  expect(unresolvedNotifications.error).toBeNull();
  expect(unresolvedNotifications.data).toHaveLength(1);
  await page.goto("/admin/producers");
  await expect(producerItem).toContainText("ページを公開停止中");
  await expect(producerItem).not.toContainText("修正の報告があります");

  // 森びとの「お知らせ」に、公開停止のページが1行で出る。行を押すと、森びとの情報の画面で、伝えられた内容が出る。
  await producerPage.goto("/producer");
  await visibleMain(producerPage)
    .getByRole("list", { name: "公開停止の商品とページ" })
    .getByRole("link", { name: /森びとのページ/ })
    .click();
  await expect(producerPage).toHaveURL(/\/producer\/profile$/);
  await expect(notice).toContainText("修正は、まだ済んでいません");
  await expect(notice).toContainText(unresolvedBody);
  await expect(notice).not.toContainText("修正を報告しました(");
  // 伝えられたあとは、ボタンと文が、もう一度出る。もう一度報告すると、また消える。
  await expect(notice).toContainText(reportGuide);
  await reportButton.click();
  await expect(producerPage).toHaveURL(/\?result=page_fix_reported$/);
  await expect(notice).toContainText("修正を報告しました(");
  await expect(reportButton).toHaveCount(0);
  await expect(notice).not.toContainText(reportGuide);

  // 管理者が、理由を入れて解除すると、公開に戻り、公開停止の間に生産者が変えた内容が出る(FR-304、FR-305)。
  await page.goto(detailPath);
  await page.getByRole("link", { name: unhideLink, exact: true }).click();
  await expect(page).toHaveURL(
    new RegExp(`${detailPath}/page-visibility/unhide\\?hide=[0-9a-f-]{36}$`),
  );
  // 解除のページは、どの公開停止を解除するのか(理由)を示す(Issue #490)。
  await expect(
    visibleMain(page)
      .getByRole("definition")
      .filter({ hasText: "カバー画像に、ほかの店の写真が使われています。" }),
  ).toBeVisible();
  await page.getByRole("button", { name: unhideButton, exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "理由を入力してください。" }),
  ).toBeVisible();
  await page.getByLabel("理由").fill("差し替えを確認しました。");
  await page.getByRole("button", { name: unhideButton, exact: true }).click();
  await expect(page).toHaveURL(/\?result=page_unhidden$/);
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "森びとのページの公開停止を解除しました。" }),
  ).toBeVisible();
  // 解除した記録は、その公開停止の記録の下に出る(公開停止の1件ごとに、1つにまとめる)。
  await expect(records).toHaveCount(1);
  await expect(records.first()).toContainText("公開停止にした(解除済み)");
  await expect(records.first()).toContainText("この公開停止を解除した");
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

test("公開停止のページに、別の理由の公開停止を追加できる。1件を解除しても公開停止のままで、最後の1件を解除すると公開停止でなくなる。すでに解除された公開停止は、もう一度は解除しない(Issue #492。FR-300、FR-304、FR-305)", async ({
  page,
  browser,
}) => {
  const db = createTestSupabase();
  const staff = await createStaff(db, { password });
  const otherStaff = await createStaff(db, { password });
  const producer = await createProducer(db, { password });
  await setProducerPage(producer.producerId, {
    displayName: "複数の公開停止の確かめ農園",
    introduction: "山の上で育てています。",
  });
  const detailPath = `/admin/producers/${producer.producerId}`;
  const firstReason = "カバー画像に、ほかの店の写真が使われています。";
  const secondReason = "紹介文に、連絡先が書かれています。";

  // ページが公開停止かと、解除した記録の件数。シークレットキーは、ページの情報の表を読めないため、データベースに直接接続して確かめる。
  async function savedState(): Promise<{ hidden: boolean; unhidden: number }> {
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
      return saved;
    } finally {
      await sql.end();
    }
  }

  // 管理者 A が、公開停止にする。
  await signInAsAdmin(page, staff);
  await page.goto(`${detailPath}/page-visibility/hide`);
  await page.getByLabel("理由").fill(firstReason);
  await page.getByRole("button", { name: hideButton, exact: true }).click();
  await expect(page).toHaveURL(/\?result=page_hidden$/);

  // 公開停止のページに、別の理由の公開停止を追加する。追加するページは、すでに公開停止であることを示す。
  await page.getByRole("link", { name: addLink, exact: true }).click();
  await expect(page).toHaveURL(
    new RegExp(`${detailPath}/page-visibility/add$`),
  );
  await expect(
    visibleMain(page)
      .getByRole("note")
      .filter({ hasText: "すでに公開停止になっています" }),
  ).toBeVisible();
  await page.getByLabel("理由").fill(secondReason);
  await page.getByRole("button", { name: addButton, exact: true }).click();
  await expect(page).toHaveURL(/\?result=page_hide_added$/);
  await expect(
    page.getByRole("status").filter({ hasText: "公開停止を追加しました。" }),
  ).toBeVisible();
  await expect(
    visibleMain(page).getByText("今の状態: 公開停止(解除していないものが2件)"),
  ).toBeVisible();
  const openHides = visibleMain(page)
    .getByRole("list", { name: "解除していない公開停止" })
    .getByRole("listitem");
  await expect(openHides).toHaveCount(2);

  // 同じ理由の公開停止は、追加しない(続けて2回送られたときに、同じものが2件できないように)。
  await page.goto(`${detailPath}/page-visibility/add`);
  await page.getByLabel("理由").fill(secondReason);
  await page.getByRole("button", { name: addButton, exact: true }).click();
  await expect(page).toHaveURL(/\?result=page_duplicate_reason$/);
  await expect(openHides).toHaveCount(2);

  // 森びとの情報の画面に、理由が、すべて出る(FR-302)。
  const producerContext = await browser.newContext();
  const producerPage = await producerContext.newPage();
  await logInAsMember(producerPage, producer.email, password);
  await expect(producerPage).toHaveURL(/\/second-factor(\?|$)/);
  await enrollFirstFactor(producerPage, producer.email);
  await producerPage.goto("/producer/profile");
  const notice = producerPage.getByRole("note").filter({
    hasText: "森町マルシェが、あなたのページを公開停止にしています",
  });
  await expect(
    notice.getByRole("list", { name: "公開停止の理由" }).getByRole("listitem"),
  ).toHaveCount(2);
  await expect(notice).toContainText(firstReason);
  await expect(notice).toContainText(secondReason);
  await expect(notice).toContainText("すべての理由について");
  await producerContext.close();

  // 管理者 A が、1件目の解除のページを開く。ページは、解除する公開停止の理由と、ほかの公開停止が残ることを示す。
  await page.goto(detailPath);
  await openHides
    .filter({ hasText: firstReason })
    .getByRole("link", { name: unhideLink, exact: true })
    .click();
  await expect(
    visibleMain(page).getByRole("definition").filter({ hasText: firstReason }),
  ).toBeVisible();
  await expect(
    visibleMain(page)
      .getByRole("note")
      .filter({ hasText: "ほかに、解除していない公開停止が1件あります" }),
  ).toBeVisible();
  const opened = new URL(page.url());
  const firstUnhidePath = opened.pathname + opened.search;

  // その間に、管理者 B が、同じ1件を解除する。ほかの公開停止が残っているため、ページは、公開停止のままである。
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await signInAsAdmin(other, otherStaff);
  await other.goto(firstUnhidePath);
  await other.getByLabel("理由").fill("差し替えを確認しました。");
  await other.getByRole("button", { name: unhideButton, exact: true }).click();
  await expect(other).toHaveURL(/\?result=page_unhidden_one$/);
  await expect(
    other.getByRole("status").filter({
      hasText: "ほかの公開停止が残っているため",
    }),
  ).toBeVisible();
  await otherContext.close();
  expect(await savedState()).toEqual({ hidden: true, unhidden: 1 });

  // 管理者 A が、開いたままのページで解除を押しても、すでに解除された公開停止は、もう一度は解除しない。
  // 残っている公開停止(見ていない2件目)も、解除されない。
  await page.getByLabel("理由").fill("差し替えを確認しました。");
  await page.getByRole("button", { name: unhideButton, exact: true }).click();
  await expect(page).toHaveURL(/\?result=page_already_unhidden$/);
  await expect(
    page.getByRole("status").filter({
      hasText: "この公開停止は、すでに解除されているため、何も変えていません。",
    }),
  ).toBeVisible();
  await expect(openHides).toHaveCount(1);
  await expect(openHides.first()).toContainText(secondReason);
  expect(await savedState()).toEqual({ hidden: true, unhidden: 1 });
  // すでに解除された公開停止の、解除のページを開き直しても、解除のボタンは出ない。
  await page.goto(firstUnhidePath);
  await expect(
    page.getByRole("alert").filter({ hasText: "すでに解除されているため" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: unhideButton, exact: true }),
  ).toHaveCount(0);

  // 最後の1件を解除すると、ページは、公開停止でなくなる。最後の1件のページには、ほかの公開停止が残る案内は出ない。
  await page.goto(detailPath);
  await openHides
    .first()
    .getByRole("link", { name: unhideLink, exact: true })
    .click();
  await expect(
    visibleMain(page).getByRole("definition").filter({ hasText: secondReason }),
  ).toBeVisible();
  await expect(
    visibleMain(page)
      .getByRole("note")
      .filter({ hasText: "ほかに、解除していない公開停止が" }),
  ).toHaveCount(0);
  await page.getByLabel("理由").fill("紹介文を確認しました。");
  await page.getByRole("button", { name: unhideButton, exact: true }).click();
  await expect(page).toHaveURL(/\?result=page_unhidden$/);
  await expect(
    visibleMain(page).getByText("今の状態: 公開停止にしていない"),
  ).toBeVisible();
  expect(await savedState()).toEqual({ hidden: false, unhidden: 2 });

  // 通知は、公開停止にしたとき、追加したとき、1件ずつ解除したときに、1件ずつ記録される(FR-302、FR-306)。
  for (const [kind, count] of [
    ["producer_page_hidden", 2],
    ["producer_page_unhidden", 2],
  ] as const) {
    const notifications = await db
      .from("sent_notifications")
      .select("id")
      .eq("kind", kind)
      .eq("recipient_producer_id", producer.producerId);
    expect(notifications.error).toBeNull();
    expect(notifications.data).toHaveLength(count);
  }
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
    page.getByRole("button", { name: hideButton, exact: true }),
  ).toHaveCount(0);

  // 公開停止でないページの、解除するページを直接開いても、ボタンは出ない。
  await page.goto(
    `/admin/producers/${removed.producerId}/page-visibility/unhide`,
  );
  await expect(
    page.getByRole("alert").filter({ hasText: "公開停止ではないため" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: unhideButton, exact: true }),
  ).toHaveCount(0);

  for (const path of [
    "page-visibility/hide",
    "page-visibility/add",
    "page-visibility/unhide",
  ]) {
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
    "page-visibility/add",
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
