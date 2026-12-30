import { randomUUID } from "node:crypto";

import { expect, type Page, test } from "@playwright/test";

import { type Admin, createStaff } from "../support/account-fixtures";
import {
  clickInAdminMenu,
  enrollFirstFactor,
  logInAsMember,
} from "../support/e2e-member";
import {
  createProducer,
  setProducerPage,
  setStripeAccountState,
} from "../support/producer-fixtures";
import { createProduct } from "../support/product-fixtures";
import { createTestSupabase, openTestDatabase } from "../support/supabase";

// 管理者が、「商品」のページ(SCR-049)で商品をさがし、理由を入れて公開停止にし、公開停止を解除する流れを、本番と同じビルドで、
// 画面から確かめる(基本設計書の TST-003。FR-177〜FR-184、FR-203、FR-221、FR-224)。
// 公開停止は、問題1件ごとの記録で、1つの商品が、同時に複数持てる(Issue #492)。
// 管理者は、スタッフで作る(TST-023)。森びとと、お客さんは、別のブラウザーで開く。
// 管理者だけが変えられること、読める範囲、記録と通知の中身は、pgTAP のテスト
// (supabase/tests/database/product_hides.test.sql)で確かめる。

test.use({ actionTimeout: 10_000 });

const password = "correct-horse-battery";

// 商品の詳細の入口(リンク)と、理由を入れるページのボタンは、言葉を分けてある(入口を押しただけでは、変わらないことが分かるように)。
const hideLink = "公開停止にする手続きに進む";
const hideButton = "商品を公開停止にする";
const addLink = "公開停止を追加する手続きに進む";
const addButton = "公開停止を追加する";
const unhideLink = "解除の手続きに進む";
const unhideButton = "この公開停止を解除する";
// 修正が済んでいないことを伝える操作(Issue #478)も、入口とボタンの言葉を分けてある。
const unresolvedLink = "修正が済んでいないことを伝える手続きに進む";
const unresolvedButton = "修正が済んでいないことを伝える";
const reportButton = "修正を報告する";
const saveButton = "変更を保存する";
const reportGuide = "下の「修正を報告する」を押してください。";
const hideReason =
  "アレルギーの表示がありません。\n原材料を、すべて書いてください。";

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

// 森びとが、会員の入口でログインし、認証要素を登録して、商品の一覧を開く。
async function signInAsProducer(page: Page, email: string): Promise<void> {
  await logInAsMember(page, email, password);
  await expect(page).toHaveURL(/\/second-factor(\?|$)/);
  await enrollFirstFactor(page, email);
  await page.goto("/producer/products");
  await expect(
    page.getByRole("heading", { level: 1, name: "商品" }),
  ).toBeVisible();
}

// 支払いの受け付けが有効な森びとを作る(商品が、お客さんに「販売中」と出る)。
async function createSellingProducer(displayName: string) {
  const db = createTestSupabase();
  const producer = await createProducer(db, {
    password,
    stripeAccountId: `acct_e2e${randomUUID().replaceAll("-", "").slice(0, 16)}`,
  });
  await setStripeAccountState(producer.producerId, {
    requirementsDue: false,
    requirementsDeadline: null,
    paymentsEnabled: true,
  });
  await setProducerPage(producer.producerId, { displayName });
  return producer;
}

// ほかのテストの商品と重ならない言葉。商品の名前に入れ、さがす言葉に使う。
function uniqueWord(): string {
  return `e2e${randomUUID().replaceAll("-", "").slice(0, 10)}`;
}

test("スタッフが、商品をさがし、理由を入れて公開停止にすると、お客さんには表示されず、森びとには理由が示される。解除すると、森びとが変えた内容で、表示に戻る(FR-177〜FR-184、FR-203、FR-221、FR-224)", async ({
  page,
  browser,
}) => {
  const db = createTestSupabase();
  const staff = await createStaff(db, { password });
  const producer = await createSellingProducer("公開停止の確かめ農園");
  const word = uniqueWord();
  const name = `${word} おにぎりの詰め合わせ`;
  const otherName = `${word} 梅干し`;
  const productId = await createProduct(producer.producerId, {
    name,
    status: "published",
  });
  await createProduct(producer.producerId, {
    name: otherName,
    status: "published",
  });
  const publicPath = `/products/${productId}`;
  const detailPath = `/admin/products/${productId}`;
  const searchPath = `/search?q=${encodeURIComponent(word)}`;

  // お客さん(ログインしていない人)の画面。
  const visitorContext = await browser.newContext();
  const visitor = await visitorContext.newPage();
  await visitor.goto(publicPath);
  await expect(visitor.getByRole("heading", { level: 1, name })).toBeVisible();

  const producerContext = await browser.newContext();
  const producerPage = await producerContext.newPage();
  await signInAsProducer(producerPage, producer.email);
  await expect(
    producerPage.getByRole("note").filter({
      hasText: "この商品は、公開停止になっています",
    }),
  ).toHaveCount(0);

  // 管理者のメニューから「商品管理」のページを開き、商品の名前でさがす。
  await signInAsAdmin(page, staff);
  await clickInAdminMenu(page, "商品管理");
  await expect(page).toHaveURL(/\/admin\/products$/);
  await expect(
    page.getByRole("heading", { level: 2, name: "公開停止にしている商品" }),
  ).toBeVisible();
  const search = page.getByRole("search");
  await search.getByLabel("商品の名前か、商品ページのアドレス").fill(word);
  await search.getByRole("button", { name: "さがす" }).click();
  await expect(page).toHaveURL(new RegExp(`\\?q=${word}$`));
  const found = visibleMain(page).getByRole("list", {
    name: "商品",
    exact: true,
  });
  await expect(found.getByRole("listitem")).toHaveCount(2);
  await expect(
    found.getByRole("link", { name: new RegExp(name) }),
  ).toBeVisible();

  // お客さんから知らされた商品ページのアドレスを貼ると、その商品の詳細が開く。
  await search
    .getByLabel("商品の名前か、商品ページのアドレス")
    .fill(`https://morimachi-marche.com${publicPath}?utm_source=line`);
  await search.getByRole("button", { name: "さがす" }).click();
  await expect(page).toHaveURL(new RegExp(`${detailPath}$`));
  await expect(
    page.getByRole("heading", { level: 1, name: "商品の詳細" }),
  ).toBeVisible();
  await expect(visibleMain(page).getByText(name).first()).toBeVisible();
  await expect(
    visibleMain(page).getByText("今の状態: 公開停止にしていない"),
  ).toBeVisible();
  await expect(
    visibleMain(page).getByText("公開停止にした記録はありません。"),
  ).toBeVisible();

  // 理由を入れるページを開いただけでは、何も変えない。理由を入れないと、公開停止にできない(FR-177)。
  await page.getByRole("link", { name: hideLink, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${detailPath}/visibility/hide$`));
  await expect(
    visibleMain(page).getByText(
      "テキストの誤りや説明の不足は、公開停止の理由になりません。",
    ),
  ).toBeVisible();
  await page.getByRole("button", { name: hideButton, exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "理由を入力してください。" }),
  ).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole("heading", { level: 1, name })).toBeVisible();

  // 理由を入れて押すと、公開停止になり、記録が、理由と操作した管理者とともに出る(FR-177、FR-184)。
  await page.getByLabel("理由").fill(hideReason);
  await page.getByRole("button", { name: hideButton, exact: true }).click();
  await expect(page).toHaveURL(/\?result=hidden$/);
  await expect(
    page.getByRole("status").filter({ hasText: "商品を公開停止にしました。" }),
  ).toBeVisible();
  const records = visibleMain(page)
    .getByRole("listitem")
    .filter({ hasText: `操作した管理者: ${staff.email}` });
  await expect(records).toHaveCount(1);
  await expect(records.first()).toContainText("公開停止にした(解除していない)");
  await expect(records.first()).toContainText(
    "原材料を、すべて書いてください。",
  );
  // 解除していない公開停止が、日時と理由とともに、1件出る。
  await expect(
    visibleMain(page).getByText("今の状態: 公開停止(解除していないものが1件)"),
  ).toBeVisible();
  const openHides = visibleMain(page).getByRole("list", {
    name: "解除していない公開停止",
  });
  await expect(openHides.getByRole("listitem")).toHaveCount(1);
  await expect(openHides.getByRole("listitem").first()).toContainText(
    "アレルギーの表示がありません。",
  );
  await expect(
    page.getByRole("link", { name: hideLink, exact: true }),
  ).toHaveCount(0);

  // 森びとへの通知が、1件記録される(FR-180)。
  const hiddenNotifications = await db
    .from("sent_notifications")
    .select("id")
    .eq("kind", "product_hidden")
    .eq("recipient_producer_id", producer.producerId);
  expect(hiddenNotifications.error).toBeNull();
  expect(hiddenNotifications.data).toHaveLength(1);

  // お客さんは、商品ページを開けず、検索にも出ない。同じ森びとのほかの商品は、変わらない(FR-178)。
  // 商品ページは、途中まで送ってから「見つかりません」を示すため、応答の状態では確かめず、画面で確かめる。
  await visitor.goto(publicPath);
  await expect(
    visitor.getByRole("heading", { name: "ページが見つかりません" }),
  ).toBeVisible();
  await visitor.goto(searchPath);
  await expect(
    visitor
      .getByRole("main")
      .getByRole("link", { name: new RegExp(otherName) }),
  ).toBeVisible();
  await expect(
    visitor.getByRole("main").getByRole("link", { name: new RegExp(name) }),
  ).toHaveCount(0);

  // 管理者は、公開停止の商品の内容を、お客さんと同じ表示で確かめられる。
  await page.getByRole("link", { name: "商品の内容を確かめる" }).click();
  await expect(page).toHaveURL(new RegExp(`${detailPath}/preview$`));
  // 管理者に向けた案内は、お客さんと同じ表示(main)の外に置いてある。
  await expect(
    page.getByText(
      "この商品は、公開停止です。お客さんには表示されていません。",
    ),
  ).toBeVisible();
  await expect(visibleMain(page).getByText(name).first()).toBeVisible();
  await expect(
    page.getByRole("button", { name: "この商品をシェアする" }),
  ).toHaveCount(0);

  // 「商品」のページの「公開停止にしている商品」に、理由とともに並ぶ。
  await page.goto("/admin/products");
  const hiddenList = visibleMain(page).getByRole("list", {
    name: "公開停止にしている商品",
  });
  const hiddenItem = hiddenList.getByRole("listitem").filter({ hasText: name });
  await expect(hiddenItem).toHaveCount(1);
  await expect(hiddenItem).toContainText("アレルギーの表示がありません。");
  await expect(
    hiddenItem.getByText("森びとが、公開停止のあとに編集しました"),
  ).toHaveCount(0);

  // 森びとの商品の一覧に、公開停止であることと理由が出る。お客さんに知らせるボタンは出ない(FR-180)。
  await producerPage.reload();
  const item = visibleMain(producerPage)
    .getByRole("listitem")
    .filter({ hasText: name });
  const notice = item.getByRole("note").filter({
    hasText: "この商品は、公開停止になっています",
  });
  await expect(notice).toBeVisible();
  await expect(notice).toContainText("アレルギーの表示がありません。");
  await expect(notice).toContainText("原材料を、すべて書いてください。");
  // 公開停止の基準は、利用規約(販売者向け)にある(FR-180)。
  await expect(
    notice.getByRole("link", { name: "利用規約(販売者向け)" }),
  ).toHaveAttribute("href", "/producer-terms");
  // 公開停止の商品は、どのタブにも入れず、タブの上に並べる。カードに、状態を変える操作と、シェア、コピーは出ない。
  await expect(
    visibleMain(producerPage).getByRole("heading", {
      level: 2,
      name: "公開停止の商品(1)",
    }),
  ).toBeVisible();
  await expect(
    // 商品の中に、公開停止の理由の並びもあるため、商品の並びの直下だけを数える。
    visibleMain(producerPage)
      .getByRole("list", { name: "公開停止", exact: true })
      .locator("> li"),
  ).toHaveCount(1);
  await expect(item.getByRole("button")).toHaveCount(0);
  const otherItem = visibleMain(producerPage)
    .getByRole("listitem")
    .filter({ hasText: otherName });
  await expect(otherItem.getByRole("note")).toHaveCount(0);
  await expect(otherItem.getByText("販売中", { exact: true })).toBeVisible();

  // 公開停止の間も、森びとは、商品を編集できる(FR-181)。保存しても、表示には戻らない(FR-203)。
  // 保存と報告は、分かれている。保存のボタンは、保存だけを行い、報告は、案内の中の「修正を報告する」で行う(FR-353)。
  await notice.getByRole("link", { name: "この商品を編集する" }).click();
  await expect(producerPage).toHaveURL(
    new RegExp(`/producer/products/${productId}$`),
  );
  await expect(
    producerPage.getByRole("heading", {
      level: 1,
      name: "公開停止の商品を編集する",
    }),
  ).toBeVisible();
  await expect(
    visibleMain(producerPage)
      .getByRole("note")
      .filter({ hasText: "アレルギーの表示がありません。" })
      .first(),
  ).toBeVisible();
  const editedName = `${word} おにぎり(原材料を書いた)`;
  await visibleMain(producerPage)
    .getByRole("textbox", { name: "商品の名前" })
    .fill(editedName);
  const productNotice = visibleMain(producerPage).getByRole("note").filter({
    hasText: "この商品は、公開停止になっています",
  });
  const reportInNotice = productNotice.getByRole("button", {
    name: reportButton,
    exact: true,
  });
  await expect(productNotice).toContainText(reportGuide);
  // 保存しただけでは、報告にならない。保存した結果に、次に行うこと(報告)が出る。
  await visibleMain(producerPage)
    .getByRole("button", { name: saveButton, exact: true })
    .click();
  await expect(producerPage).toHaveURL(/\?result=saved_fix_pending$/);
  await expect(
    visibleMain(producerPage).getByText(
      "変更を保存しました。修正が済んだら、ページの上の「修正を報告する」を押してください。",
    ),
  ).toBeVisible();
  await expect(
    visibleMain(producerPage)
      .getByRole("list", { name: "公開停止の理由" })
      .getByRole("listitem"),
  ).not.toContainText("修正を報告しました(");
  await reportInNotice.click();
  await expect(producerPage).toHaveURL(/\?result=fix_reported$/);
  await expect(productNotice).toContainText(
    "森町マルシェに修正を報告しました。確認をお待ちください。",
  );
  // 公開停止の案内の、その理由の下に、報告したことが出る。
  await expect(
    visibleMain(producerPage)
      .getByRole("list", { name: "公開停止の理由" })
      .getByRole("listitem"),
  ).toContainText("修正を報告しました(");
  // 報告が済んだあとは、まだ報告していないように見えないよう、報告のボタンと、報告を求める文を出さない。保存のボタンは、残る。
  await expect(reportInNotice).toHaveCount(0);
  await expect(productNotice).not.toContainText(reportGuide);
  await expect(
    visibleMain(producerPage).getByRole("button", {
      name: saveButton,
      exact: true,
    }),
  ).toBeVisible();
  // シークレットキーは、商品の表を読めないため、データベースに直接接続して確かめる。
  const sql = openTestDatabase();
  try {
    await expect
      .poll(async () => {
        const [saved] = await sql<{ name: string; hidden: boolean }[]>`
          select name, hidden_at is not null as hidden from public.products where id = ${productId}
        `;
        return saved.hidden ? saved.name : null;
      })
      .toBe(editedName);
  } finally {
    await sql.end();
  }
  await visitor.goto(publicPath);
  await expect(
    visitor.getByRole("heading", { name: "ページが見つかりません" }),
  ).toBeVisible();

  // 管理者の画面に、森びとが編集したことが出る。
  await page.goto(detailPath);
  await expect(
    visibleMain(page)
      .getByRole("note")
      .filter({ hasText: "森びとが、公開停止のあとに商品を編集しました" }),
  ).toBeVisible();

  // 修正の報告があった公開停止に、札が出る。管理者は、まだ解除できないときに、修正が済んでいないことを伝える(FR-354)。
  const openHide = visibleMain(page)
    .getByRole("list", { name: "解除していない公開停止" })
    .getByRole("listitem");
  await expect(openHide).toContainText("修正の報告があります");
  await page.getByRole("link", { name: unresolvedLink, exact: true }).click();
  await expect(page).toHaveURL(
    new RegExp(`${detailPath}/visibility/unresolved\\?hide=[0-9a-f-]{36}$`),
  );
  // どの公開停止についてか(理由)を示す。内容を入れないと、送れない。
  await expect(
    visibleMain(page)
      .getByRole("definition")
      .filter({ hasText: "アレルギーの表示がありません。" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: unresolvedButton, exact: true })
    .click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "まだ済んでいない点を入れてください。" }),
  ).toBeVisible();
  const unresolvedBody = "卵の表示が、まだありません。";
  await page.getByLabel("まだ済んでいない点").fill(unresolvedBody);
  await page
    .getByRole("button", { name: unresolvedButton, exact: true })
    .click();
  await expect(page).toHaveURL(/\?result=unresolved_sent$/);
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "修正が済んでいないことを、森びとに伝えました。" }),
  ).toBeVisible();
  // 伝えると、報告の札と、伝える入口は消え、伝えた内容が出る。商品は、公開停止のままである。
  await expect(openHide).toContainText(unresolvedBody);
  await expect(openHide).not.toContainText("修正の報告があります");
  await expect(
    page.getByRole("link", { name: unresolvedLink, exact: true }),
  ).toHaveCount(0);
  await expect(
    visibleMain(page).getByText("今の状態: 公開停止(解除していないものが1件)"),
  ).toBeVisible();
  const unresolvedNotifications = await db
    .from("sent_notifications")
    .select("id")
    .eq("kind", "product_hide_unresolved")
    .eq("recipient_producer_id", producer.producerId);
  expect(unresolvedNotifications.error).toBeNull();
  expect(unresolvedNotifications.data).toHaveLength(1);

  // 森びとの「お知らせ」に、公開停止の商品が1行で出る。行を押すと、編集の画面で、伝えられた内容が、その理由の下に出る。
  await producerPage.goto("/producer");
  await visibleMain(producerPage)
    .getByRole("list", { name: "公開停止の商品とページ" })
    .getByRole("link")
    .filter({ hasText: editedName })
    .click();
  await expect(producerPage).toHaveURL(
    new RegExp(`/producer/products/${productId}$`),
  );
  const reasonItem = visibleMain(producerPage)
    .getByRole("list", { name: "公開停止の理由" })
    .getByRole("listitem");
  await expect(reasonItem).toContainText("修正は、まだ済んでいません");
  await expect(reasonItem).toContainText(unresolvedBody);
  await expect(reasonItem).not.toContainText("修正を報告しました(");
  await expect(productNotice).toContainText(reportGuide);
  // 森びとは、修正して、もう一度報告できる。管理者の画面に、もう一度、札が出る。
  await reportInNotice.click();
  await expect(producerPage).toHaveURL(/\?result=fix_reported$/);
  await expect(reasonItem).toContainText("修正を報告しました(");
  await expect(reportInNotice).toHaveCount(0);
  await expect(productNotice).not.toContainText(reportGuide);
  await page.goto(detailPath);
  await expect(openHide).toContainText("修正の報告があります");

  // 管理者が、理由を入れて解除すると、公開停止の間に森びとが変えた内容で、表示に戻る(FR-183、FR-221)。
  await page.getByRole("link", { name: unhideLink, exact: true }).click();
  await expect(page).toHaveURL(
    new RegExp(`${detailPath}/visibility/unhide\\?hide=[0-9a-f-]{36}$`),
  );
  // 解除のページは、どの公開停止を解除するのか(理由)を示す(Issue #490)。
  await expect(
    visibleMain(page)
      .getByRole("definition")
      .filter({ hasText: "アレルギーの表示がありません。" }),
  ).toBeVisible();
  await page.getByRole("button", { name: unhideButton, exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "理由を入力してください。" }),
  ).toBeVisible();
  await page.getByLabel("理由").fill("原材料の表示を確認しました。");
  await page.getByRole("button", { name: unhideButton, exact: true }).click();
  await expect(page).toHaveURL(/\?result=unhidden$/);
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "商品の公開停止を解除しました。" }),
  ).toBeVisible();
  await expect(
    visibleMain(page).getByText("今の状態: 公開停止にしていない"),
  ).toBeVisible();
  // 解除した記録は、その公開停止の記録の下に出る(公開停止の1件ごとに、1つにまとめる)。
  const closedRecords = visibleMain(page)
    .getByRole("list", { name: "これまでの公開停止の記録" })
    .getByRole("listitem");
  await expect(closedRecords).toHaveCount(1);
  await expect(closedRecords.first()).toContainText("公開停止にした(解除済み)");
  await expect(closedRecords.first()).toContainText("この公開停止を解除した");
  await expect(closedRecords.first()).toContainText(
    "原材料の表示を確認しました。",
  );

  // 解除した通知が、1件記録される(FR-224)。
  const unhiddenNotifications = await db
    .from("sent_notifications")
    .select("id")
    .eq("kind", "product_unhidden")
    .eq("recipient_producer_id", producer.producerId);
  expect(unhiddenNotifications.error).toBeNull();
  expect(unhiddenNotifications.data).toHaveLength(1);

  await visitor.goto(publicPath);
  await expect(
    visitor.getByRole("heading", { level: 1, name: editedName }),
  ).toBeVisible();
  await producerPage.goto("/producer/products");
  await expect(
    visibleMain(producerPage).getByRole("note").filter({
      hasText: "この商品は、公開停止になっています",
    }),
  ).toHaveCount(0);

  await visitorContext.close();
  await producerContext.close();
});

test("公開停止の商品に、別の理由の公開停止を追加できる。1件を解除しても表示に戻らず、最後の1件を解除すると表示に戻る。すでに解除された公開停止は、もう一度は解除しない(Issue #492。FR-177、FR-183、FR-203)", async ({
  page,
  browser,
}) => {
  const db = createTestSupabase();
  const staff = await createStaff(db, { password });
  const otherStaff = await createStaff(db, { password });
  const producer = await createSellingProducer("複数の公開停止の確かめ農園");
  const name = `${uniqueWord()} 複数の公開停止を確かめる商品`;
  const productId = await createProduct(producer.producerId, {
    name,
    status: "published",
  });
  const detailPath = `/admin/products/${productId}`;
  const publicPath = `/products/${productId}`;
  const firstReason = "アレルギーの表示がありません。";
  const secondReason = "写真が、ほかの商品のものです。";

  const visitorContext = await browser.newContext();
  const visitor = await visitorContext.newPage();
  async function expectHiddenFromVisitor(): Promise<void> {
    await visitor.goto(publicPath);
    await expect(
      visitor.getByRole("heading", { name: "ページが見つかりません" }),
    ).toBeVisible();
  }

  // 管理者 A が、公開停止にする。
  await signInAsAdmin(page, staff);
  await page.goto(`${detailPath}/visibility/hide`);
  await page.getByLabel("理由").fill(firstReason);
  await page.getByRole("button", { name: hideButton, exact: true }).click();
  await expect(page).toHaveURL(/\?result=hidden$/);

  // 商品を、非公開か公開にする。森びとの画面には、公開停止の間、この操作を出さないため、データベースに直接接続して変える。
  async function setStatus(status: "archived" | "published"): Promise<void> {
    const sql = openTestDatabase();
    try {
      await sql`update public.products set status = ${status} where id = ${productId}`;
    } finally {
      await sql.end();
    }
  }

  // 公開停止の商品に、別の理由の公開停止を追加する。追加するページは、すでに公開停止であることを示す。
  // 公開停止の間に非公開になった商品にも、追加できる(解除したあとに、森びとが公開に戻せるため)。
  await setStatus("archived");
  await page.reload();
  await expect(
    visibleMain(page).getByText(
      "すべて解除しても、森びとが非公開にしているため、商品は、お客さんに表示されません。",
    ),
  ).toBeVisible();
  await page.getByRole("link", { name: addLink, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${detailPath}/visibility/add$`));
  await expect(
    visibleMain(page)
      .getByRole("note")
      .filter({ hasText: "すでに公開停止になっています" }),
  ).toBeVisible();
  await page.getByLabel("理由").fill(secondReason);
  await page.getByRole("button", { name: addButton, exact: true }).click();
  await expect(page).toHaveURL(/\?result=hide_added$/);
  await setStatus("published");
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
  await page.goto(`${detailPath}/visibility/add`);
  await page.getByLabel("理由").fill(secondReason);
  await page.getByRole("button", { name: addButton, exact: true }).click();
  await expect(page).toHaveURL(/\?result=duplicate_reason$/);
  await expect(openHides).toHaveCount(2);

  // 「商品管理」のページの「公開停止にしている商品」に、理由が、すべて並ぶ(FR-348)。
  await page.goto("/admin/products");
  const hiddenItem = visibleMain(page)
    .getByRole("list", { name: "公開停止にしている商品" })
    .getByRole("listitem")
    .filter({ hasText: name });
  await expect(hiddenItem).toContainText("解除していない公開停止(2件)");
  await expect(hiddenItem).toContainText(firstReason);
  await expect(hiddenItem).toContainText(secondReason);

  // 森びとの商品の一覧と、編集の画面に、理由が、すべて出る(FR-180)。
  const producerContext = await browser.newContext();
  const producerPage = await producerContext.newPage();
  await signInAsProducer(producerPage, producer.email);
  const notice = visibleMain(producerPage)
    .getByRole("listitem")
    .filter({ hasText: name })
    .getByRole("note")
    .filter({ hasText: "この商品は、公開停止になっています" });
  await expect(notice.getByText("理由(2件)")).toBeVisible();
  await expect(notice).toContainText(firstReason);
  await expect(notice).toContainText(secondReason);
  await producerPage.goto(`/producer/products/${productId}`);
  const editNotice = visibleMain(producerPage)
    .getByRole("note")
    .filter({ hasText: "この商品は、公開停止になっています" });
  await expect(
    editNotice
      .getByRole("list", { name: "公開停止の理由" })
      .getByRole("listitem"),
  ).toHaveCount(2);
  await expect(editNotice).toContainText("すべての理由について");
  await producerContext.close();
  await expectHiddenFromVisitor();

  // 管理者 A が、1件目の解除のページを開く。ページは、解除する公開停止の理由と、ほかの公開停止が残ることを示す。
  await page.goto(detailPath);
  await openHides
    .filter({ hasText: firstReason })
    .getByRole("link", { name: unhideLink, exact: true })
    .click();
  await expect(page).toHaveURL(
    new RegExp(`${detailPath}/visibility/unhide\\?hide=[0-9a-f-]{36}$`),
  );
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

  // その間に、管理者 B が、同じ1件を解除する。ほかの公開停止が残っているため、商品は、表示に戻らない。
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await signInAsAdmin(other, otherStaff);
  await other.goto(firstUnhidePath);
  await other.getByLabel("理由").fill("表示を確認しました。");
  await other.getByRole("button", { name: unhideButton, exact: true }).click();
  await expect(other).toHaveURL(/\?result=unhidden_one$/);
  await expect(
    other.getByRole("status").filter({
      hasText:
        "ほかの公開停止が残っているため、商品は、お客さんに表示されないままです。",
    }),
  ).toBeVisible();
  await otherContext.close();
  await expectHiddenFromVisitor();

  // 管理者 A が、開いたままのページで解除を押しても、すでに解除された公開停止は、もう一度は解除しない。
  // 残っている公開停止(見ていない2件目)も、解除されない。
  await page.getByLabel("理由").fill("表示を確認しました。");
  await page.getByRole("button", { name: unhideButton, exact: true }).click();
  await expect(page).toHaveURL(/\?result=already_unhidden$/);
  await expect(
    page.getByRole("status").filter({
      hasText: "この公開停止は、すでに解除されているため、何も変えていません。",
    }),
  ).toBeVisible();
  await expect(openHides).toHaveCount(1);
  await expect(openHides.first()).toContainText(secondReason);
  // シークレットキーは、商品の表を読めないため、データベースに直接接続して確かめる。
  const sql = openTestDatabase();
  try {
    const [saved] = await sql<{ hidden: boolean; unhidden: number }[]>`
      select
        p.hidden_at is not null as hidden,
        (select count(*)::integer from public.product_hide_records r
         where r.product_id = p.id and r.action = 'unhidden') as unhidden
      from public.products p
      where p.id = ${productId}
    `;
    expect(saved).toEqual({ hidden: true, unhidden: 1 });
  } finally {
    await sql.end();
  }
  // すでに解除された公開停止の、解除のページを開き直しても、解除のボタンは出ない。
  await page.goto(firstUnhidePath);
  await expect(
    page.getByRole("alert").filter({ hasText: "すでに解除されているため" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: unhideButton, exact: true }),
  ).toHaveCount(0);

  // 最後の1件を解除すると、商品は、表示に戻る。最後の1件のページには、ほかの公開停止が残る案内は出ない。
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
  await page.getByLabel("理由").fill("写真を確認しました。");
  await page.getByRole("button", { name: unhideButton, exact: true }).click();
  await expect(page).toHaveURL(/\?result=unhidden$/);
  await expect(
    visibleMain(page).getByText("今の状態: 公開停止にしていない"),
  ).toBeVisible();
  await visitor.goto(publicPath);
  await expect(visitor.getByRole("heading", { level: 1, name })).toBeVisible();

  // 通知は、公開停止にしたとき、追加したとき、1件ずつ解除したときに、1件ずつ記録される(FR-180、FR-224)。
  for (const [kind, count] of [
    ["product_hidden", 2],
    ["product_unhidden", 2],
  ] as const) {
    const notifications = await db
      .from("sent_notifications")
      .select("id")
      .eq("kind", kind)
      .eq("recipient_producer_id", producer.producerId);
    expect(notifications.error).toBeNull();
    expect(notifications.data).toHaveLength(count);
  }
  await visitorContext.close();
});

test("森びとの詳細から、その森びとの商品だけを並べられる。非公開の商品、役割が外れた森びとの商品、記録にない商品では、公開停止にするボタンが出ない(FR-177)", async ({
  page,
}) => {
  const db = createTestSupabase();
  const staff = await createStaff(db, { password });
  const producer = await createSellingProducer("商品を並べる農園");
  const word = uniqueWord();
  const published = await createProduct(producer.producerId, {
    name: `${word} 公開した商品`,
    status: "published",
  });
  const archived = await createProduct(producer.producerId, {
    name: `${word} 非公開の商品`,
    status: "archived",
  });
  await createProduct(producer.producerId, {
    name: `${word} 下書きの商品`,
    status: "draft",
  });
  const removed = await createProducer(db, { removed: true });
  const removedProduct = await createProduct(removed.producerId, {
    name: `${word} 役割が外れた森びとの商品`,
    status: "published",
  });

  await signInAsAdmin(page, staff);
  // 森びとの詳細から移ると、その森びとの、公開した商品だけが並ぶ(下書きと、公開停止でない非公開の商品は並ばない)。
  await page.goto(`/admin/producers/${producer.producerId}`);
  await page.getByRole("link", { name: "この森びとの商品を見る" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/admin/products\\?producer=${producer.producerId}$`),
  );
  await expect(
    visibleMain(page).getByText(
      "森びと「商品を並べる農園」の商品だけを表示しています。",
    ),
  ).toBeVisible();
  const listed = visibleMain(page).getByRole("list", {
    name: "商品",
    exact: true,
  });
  await expect(listed.getByRole("listitem")).toHaveCount(1);
  await listed
    .getByRole("link", { name: new RegExp(`${word} 公開した商品`) })
    .click();
  await expect(page).toHaveURL(new RegExp(`/admin/products/${published}$`));
  await expect(
    page.getByRole("link", { name: hideLink, exact: true }),
  ).toBeVisible();

  // 非公開の商品と、役割が外れた森びとの商品は、理由を入れるページを直接開いても、ボタンは出ない。
  const cases = [
    {
      productId: archived,
      message:
        "森びとが非公開にしている商品は、お客さんに表示されていないため、公開停止にできません。",
    },
    {
      productId: removedProduct,
      message:
        "役割が外れた森びとの商品は、お客さんが開けないため、公開停止にできません。",
    },
  ];
  for (const { productId, message } of cases) {
    await page.goto(`/admin/products/${productId}`);
    await expect(
      page.getByRole("heading", { level: 1, name: "商品の詳細" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: hideLink, exact: true }),
    ).toHaveCount(0);
    await page.goto(`/admin/products/${productId}/visibility/hide`);
    await expect(
      page.getByRole("alert").filter({ hasText: message }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: hideButton, exact: true }),
    ).toHaveCount(0);
  }
  // 公開停止でない商品の、解除するページと、公開停止を追加するページを直接開いても、ボタンは出ない。
  for (const path of ["visibility/unhide", "visibility/add"]) {
    await page.goto(`/admin/products/${published}/${path}`);
    await expect(
      page.getByRole("alert").filter({ hasText: "公開停止ではないため" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /公開停止/ })).toHaveCount(0);
  }
  // 記録にない商品。
  for (const path of [
    "visibility/hide",
    "visibility/add",
    "visibility/unhide",
  ]) {
    await page.goto(
      `/admin/products/00000000-0000-4000-8000-000000000000/${path}`,
    );
    await expect(
      page.getByRole("alert").filter({ hasText: "この商品は見つかりません。" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /公開停止/ })).toHaveCount(0);
  }
});

test("ログインしていない人と、森びとの本人は、管理者の商品のページを開けず、管理者の入口へ移る(AUTH-008、FR-203)", async ({
  page,
}) => {
  const db = createTestSupabase();
  const producer = await createProducer(db, { password });
  const productId = await createProduct(producer.producerId, {
    name: `${uniqueWord()} 自分の商品`,
    status: "published",
  });
  const paths = [
    "/admin/products",
    `/admin/products/${productId}`,
    `/admin/products/${productId}/preview`,
    `/admin/products/${productId}/visibility/hide`,
    `/admin/products/${productId}/visibility/add`,
    `/admin/products/${productId}/visibility/unhide`,
  ];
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
