import { randomUUID } from "node:crypto";

import { expect, type Locator, type Page, test } from "@playwright/test";

import { type Admin, createStaff } from "../support/account-fixtures";
import {
  clickInAdminMenu,
  clickSettingRow,
  enrollFirstFactor,
} from "../support/e2e-member";
import {
  dropWithKeyboard,
  liftAndMoveWithKeyboard,
} from "../support/e2e-sortable";
import { deleteAllHomeCarouselSlides } from "../support/home-carousel-fixtures";
import { createHomeSection } from "../support/home-section-fixtures";
import { createPhotoWithLocation } from "../support/photo";
import {
  createProducer,
  setProducerPage,
  setStripeAccountState,
} from "../support/producer-fixtures";
import { createProduct } from "../support/product-fixtures";
import { createTestSupabase } from "../support/supabase";

// 管理者が、トップページのセクションを、追加し、並べるものを選び、並べ替え、外し、削除する流れと、トップページ(SCR-061)と
// セクションのすべてを並べるページの表示を、本番と同じビルドで、画面から確かめる(基本設計書の TST-003。Issue #436)。
// セクションは、サイトに1つの並びで、数の上限(10個)もあるため、このファイルは、ほかの E2E テストが終わってから動かす
// (playwright.config.ts の chromium-serial。TST-023)。ファイルの中のテストも、順に動かす。
// ほかのテストの森びとと商品も、候補に並ぶため、このテストだけの言葉を名前に入れて、名前で検索して選ぶ。
// 管理者だけが書けること、上限、出してよいものだけを返すことは、pgTAP のテスト
// (supabase/tests/database/home_sections.test.sql)で確かめる。
// トップページのカルーセル(Issue #448)も、サイトに1つの並びで、枚数の上限(8枚)があるため、このファイルで確かめる
// (ほかの E2E テストが終わってから動くファイルは、1つにまとめる。CONTRIBUTING.md の「フォルダ構成」)。
// カルーセルの、管理者だけが書けること、上限、画像がファイルの保存にあることの確かめは、pgTAP のテスト
// (supabase/tests/database/home_carousel.test.sql)で確かめる。

test.describe.configure({ mode: "serial" });
test.use({ actionTimeout: 10_000 });

const password = "correct-horse-battery";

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

// 編集の画面で、名前で検索して、候補を1つ追加する。追加すると、その行が「追加済み」に変わる。
async function searchAndAdd(page: Page, name: string): Promise<void> {
  const main = visibleMain(page);
  await main.getByLabel("名前で検索する").fill(name);
  await main.getByRole("button", { name: "検索", exact: true }).click();
  await expect(page).toHaveURL(/[?&]q=/);
  const candidate = visibleMain(page)
    .getByRole("list", { name: "追加の候補" })
    .getByRole("listitem")
    .filter({ hasText: name });
  await candidate
    .getByRole("button", { name: `「${name}」を追加する` })
    .click();
  await expect(candidate.getByText("追加済み")).toBeVisible();
}

// トップページの、その見出しのセクション。
function homeSection(page: Page, heading: string): Locator {
  return visibleMain(page).getByRole("region", { name: heading, exact: true });
}

test("ログインしていない人は、セクションの画面を開けず、管理者の入口へ移る(AUTH-008)", async ({
  page,
}) => {
  await page.goto("/admin/home-sections");
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.goto(`/admin/home-sections/${randomUUID()}`);
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test("スタッフが、森びとのセクションを追加し、名前で検索して並べ、並べ替え、外し、削除する。トップページには、ページを公開している森びとだけが出る(FR-337〜FR-339、FR-341)", async ({
  page,
  browser,
}) => {
  const db = createTestSupabase();
  const staff = await createStaff(db, { password });
  // このテストだけの言葉。見出しと名前に入れて、ほかのテストのものと見分ける。
  const mark = randomUUID().slice(0, 8);
  const heading = `癒しスポット${mark}`;
  const firstName = `一つ目の店${mark}`;
  const secondName = `二つ目の店${mark}`;
  const first = await createProducer(db);
  await setProducerPage(first.producerId, {
    displayName: firstName,
    offerings: "コーヒー豆",
  });
  const second = await createProducer(db);
  await setProducerPage(second.producerId, { displayName: secondName });
  const preparing = await createProducer(db);
  await setProducerPage(preparing.producerId, {
    displayName: `準備中の店${mark}`,
    published: false,
  });

  await signInAsAdmin(page, staff);
  await clickInAdminMenu(page, "トップページの設定");
  await clickSettingRow(page, "セクション");
  await expect(
    page.getByRole("heading", { level: 1, name: "トップページのセクション" }),
  ).toBeVisible();
  await visibleMain(page)
    .getByRole("link", { name: "セクションを追加する" })
    .click();
  await expect(page).toHaveURL(/\/admin\/home-sections\/new$/);

  // 何も入れずに送ると、追加されず、入れていない項目が示される。
  const addButton = visibleMain(page).getByRole("button", {
    name: "セクションを追加する",
  });
  await addButton.click();
  await expect(
    visibleMain(page)
      .getByRole("alert")
      .filter({ hasText: "入力していない必須の項目が2つあります。" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/home-sections\/new$/);

  await visibleMain(page)
    .getByRole("radio", { name: /^森びと/ })
    .check();
  await visibleMain(page).getByLabel("見出し", { exact: true }).fill(heading);
  await visibleMain(page)
    .getByLabel("見出しの下の一言")
    .fill("ゆっくり過ごせます");
  await addButton.click();
  await expect(page).toHaveURL(
    /\/admin\/home-sections\/[0-9a-f-]{36}\?result=created$/,
  );
  const editPath = new URL(page.url()).pathname;
  const sectionId = editPath.split("/").pop()!;
  await expect(
    visibleMain(page).getByText("セクションを追加しました。", { exact: false }),
  ).toBeVisible();
  await expect(
    visibleMain(page).getByText("まだ何も並べていません。", { exact: false }),
  ).toBeVisible();

  // 何も並べていないセクションは、トップページに出ない。
  const visitorContext = await browser.newContext();
  const visitor = await visitorContext.newPage();
  await visitor.goto("/");
  await expect(
    visitor.getByRole("heading", { level: 2, name: "新しい商品" }),
  ).toBeVisible();
  await expect(homeSection(visitor, heading)).toHaveCount(0);

  // ページを公開していない森びとは、候補に出ない。
  await visibleMain(page)
    .getByLabel("名前で検索する")
    .fill(`準備中の店${mark}`);
  await visibleMain(page)
    .getByRole("button", { name: "検索", exact: true })
    .click();
  await expect(
    visibleMain(page).getByText("見つかりませんでした。", { exact: false }),
  ).toBeVisible();

  await searchAndAdd(page, firstName);
  await searchAndAdd(page, secondName);
  const items = visibleMain(page)
    .getByRole("list", { name: "並べる森びと" })
    .getByRole("listitem");
  await expect(items).toHaveText([
    new RegExp(`^${firstName}`),
    new RegExp(`^${secondName}`),
  ]);

  // トップページに、見出し、一言、森びとのカードが、管理者が並べた順に出る。カードを押すと、森びとのページが開く。
  await visitor.goto("/");
  const section = homeSection(visitor, heading);
  await expect(section.getByText("ゆっくり過ごせます")).toBeVisible();
  const cards = section
    .getByRole("list", { name: heading })
    .getByRole("listitem");
  await expect(cards).toHaveText([
    new RegExp(firstName),
    new RegExp(secondName),
  ]);
  await expect(cards.first()).toContainText("コーヒー豆");
  // 2件だけのため、「もっと見る」は出ない。
  await expect(section.getByRole("link", { name: /もっと見る/ })).toHaveCount(
    0,
  );
  await cards.first().getByRole("link").click();
  await expect(visitor).toHaveURL(
    new RegExp(`/producers/${first.producerId}$`),
  );
  await expect(
    visitor.getByRole("heading", { level: 1, name: firstName }),
  ).toBeVisible();

  // キーボードで、つまみを持って動かすと、順が入れ替わり、同じ行のつまみに戻る。「↑」「↓」のボタンは、ない。
  await expect(
    visibleMain(page).getByRole("button", { name: /へ動かす$/ }),
  ).toHaveCount(0);
  const secondHandle = visibleMain(page).getByRole("button", {
    name: `「${secondName}」の順番を変える`,
  });
  await liftAndMoveWithKeyboard(page, secondHandle, "ArrowUp", [
    "2件のうち1番目です。",
  ]);
  await dropWithKeyboard(page);
  await expect(items).toHaveText([
    new RegExp(`^${secondName}`),
    new RegExp(`^${firstName}`),
  ]);
  await expect(secondHandle).toBeEnabled();
  await expect(secondHandle).toBeFocused();

  // つまみを押したまま動かしても、順が入れ替わる。開き直しても、動かした順のままである。
  const handles = visibleMain(page)
    .getByRole("list", { name: "並べる森びと" })
    .locator("[data-drag-handle]");
  await expect(async () => {
    await handles.nth(1).scrollIntoViewIfNeeded();
    const from = (await handles.nth(1).boundingBox())!;
    const to = (await handles.nth(0).boundingBox())!;
    const x = from.x + from.width / 2;
    await page.mouse.move(x, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(x, from.y + from.height / 2 - 20, { steps: 4 });
    await page.mouse.move(x, to.y + 10, { steps: 12 });
    await page.mouse.up();
    await expect(items).toHaveText(
      [new RegExp(`^${firstName}`), new RegExp(`^${secondName}`)],
      { timeout: 3_000 },
    );
  }).toPass();
  // 動かした順は、保存が終わる前に画面に出る。保存の間は、つまみを押せないため、押せるようになるのを待ってから、開き直す
  // (保存が終わる前に開き直すと、前の順が読まれる)。
  await expect(secondHandle).toBeEnabled();
  await page.reload();
  await expect(
    visibleMain(page)
      .getByRole("list", { name: "並べる森びと" })
      .getByRole("listitem"),
  ).toHaveText([new RegExp(`^${firstName}`), new RegExp(`^${secondName}`)]);

  // 見出しを変えると、保存され、トップページの見出しも変わる。
  const newHeading = `森町の癒しスポット${mark}`;
  await visibleMain(page)
    .getByLabel("見出し", { exact: true })
    .fill(newHeading);
  await visibleMain(page)
    .getByRole("button", { name: "変更を保存する" })
    .click();
  await expect(
    visibleMain(page).getByText("変更を保存しました。"),
  ).toBeVisible();
  await visitor.goto("/");
  await expect(homeSection(visitor, newHeading)).toBeVisible();
  await expect(homeSection(visitor, heading)).toHaveCount(0);

  // 森びとがページを準備中に戻すと、トップページから外れるが、登録は残り、管理者の画面に、出ていないことが示される。
  await setProducerPage(second.producerId, {
    displayName: secondName,
    published: false,
  });
  await visitor.goto("/");
  await expect(
    homeSection(visitor, newHeading)
      .getByRole("list", { name: newHeading })
      .getByRole("listitem"),
  ).toHaveText([new RegExp(firstName)]);
  await page.reload();
  await expect(
    visibleMain(page)
      .getByRole("list", { name: "並べる森びと" })
      .getByRole("listitem")
      .filter({ hasText: secondName }),
  ).toContainText("公開されていないため、トップページに出ていません。");
  await page.goto("/admin/home-sections");
  await expect(
    visibleMain(page)
      .getByRole("list", { name: "セクション" })
      .getByRole("listitem")
      .filter({ hasText: newHeading }),
  ).toContainText("1件は、公開されていないため、トップページに出ていません。");

  // 外すと、並びからなくなる。出すものがなくなったセクションは、トップページに出ない。
  await page.goto(editPath);
  await visibleMain(page)
    .getByRole("button", { name: `「${firstName}」を外す` })
    .click();
  await expect(
    visibleMain(page)
      .getByRole("list", { name: "並べる森びと" })
      .getByRole("listitem"),
  ).toHaveText([new RegExp(`^${secondName}`)]);
  await visitor.goto("/");
  await expect(homeSection(visitor, newHeading)).toHaveCount(0);
  // セクションのすべてを並べるページも、見つからないと示す。
  await visitor.goto(`/sections/${sectionId}`);
  await expect(
    visitor.getByRole("heading", { name: "ページが見つかりません" }),
  ).toBeVisible();

  // 削除は、確認をはさむ。削除すると、一覧に戻り、セクションがなくなる。
  await visibleMain(page)
    .getByRole("button", { name: "このセクションを削除する" })
    .click();
  await visibleMain(page).getByRole("button", { name: "キャンセル" }).click();
  await visibleMain(page)
    .getByRole("button", { name: "このセクションを削除する" })
    .click();
  await visibleMain(page)
    .getByRole("button", { name: "削除する", exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/home-sections\?result=deleted$/);
  await expect(
    visibleMain(page).getByText("セクションを削除しました。"),
  ).toBeVisible();
  await expect(visibleMain(page).getByText(newHeading)).toHaveCount(0);
  await page.goto(editPath);
  await expect(
    page.getByRole("heading", { name: "ページが見つかりません" }),
  ).toBeVisible();

  await visitorContext.close();
});

test("商品のセクションは、トップページに8件まで出て、「もっと見る」で、すべてを並べたページに移る。セクションの順は、管理者の画面で変えられる(FR-337〜FR-340)", async ({
  page,
  browser,
}) => {
  const db = createTestSupabase();
  const staff = await createStaff(db, { password });
  const mark = randomUUID().slice(0, 8);
  const shop = await createProducer(db);
  await setProducerPage(shop.producerId, { displayName: `商品の店${mark}` });
  await setStripeAccountState(shop.producerId, {
    requirementsDue: false,
    requirementsDeadline: null,
    paymentsEnabled: true,
  });
  // 9件の商品を、並べる順に作る。2件目は、販売を止めた商品。
  const productIds: string[] = [];
  for (let index = 1; index <= 9; index += 1) {
    productIds.push(
      await createProduct(shop.producerId, {
        name: `商品${index}番${mark}`,
        status: "published",
        salesStopped: index === 2,
      }),
    );
  }
  const draft = await createProduct(shop.producerId, {
    name: `下書き${mark}`,
    status: "draft",
  });
  const productHeading = `リピーター続出の商品${mark}`;
  const producerHeading = `森びとの並び${mark}`;
  // 順を決めて作る(ほかのセクションより後ろ)。商品のセクションを、森びとのセクションの前に置く。
  const base = 1_500_000_000 + Math.floor(Math.random() * 100_000_000);
  const productSection = await createHomeSection({
    kind: "product",
    heading: productHeading,
    note: "何度も買われています",
    sortOrder: base,
    // 下書きの商品は、登録が残っていても、出ない。
    targetIds: [productIds[0], draft, ...productIds.slice(1)],
  });
  await createHomeSection({
    kind: "producer",
    heading: producerHeading,
    sortOrder: base + 1,
    targetIds: [shop.producerId],
  });

  const visitorContext = await browser.newContext();
  const visitor = await visitorContext.newPage();
  await visitor.goto("/");
  const section = homeSection(visitor, productHeading);
  const cards = section
    .getByRole("list", { name: productHeading })
    .getByRole("listitem");
  await expect(cards).toHaveCount(8);
  await expect(cards.first()).toContainText(`商品1番${mark}`);
  await expect(cards.nth(7)).toContainText(`商品8番${mark}`);
  // 販売を止めた商品は、商品の一覧と同じ札を付けて出る(FR-034)。
  await expect(cards.nth(1)).toContainText("販売停止中");
  await expect(cards.first()).not.toContainText("販売停止中");
  // セクションは、「新しい商品」の上に、管理者が決めた順に並ぶ。
  const headings = await visibleMain(visitor)
    .getByRole("heading", { level: 2 })
    .allTextContents();
  expect(headings.indexOf(productHeading)).toBeGreaterThanOrEqual(0);
  expect(headings.indexOf(productHeading)).toBeLessThan(
    headings.indexOf(producerHeading),
  );
  expect(headings.indexOf(producerHeading)).toBeLessThan(
    headings.indexOf("新しい商品"),
  );

  // 「新しい商品」も、セクションと同じ、1段の並びで、8件まで出る(このテストで、公開した商品を9件作っている)。
  await expect(
    homeSection(visitor, "新しい商品")
      .getByRole("list", { name: "新しい商品" })
      .getByRole("listitem"),
  ).toHaveCount(8);

  // 「もっと見る」で、すべてを並べたページに移る。下書きの商品は出ない。
  await section
    .getByRole("link", { name: `「${productHeading}」をもっと見る` })
    .click();
  await expect(visitor).toHaveURL(new RegExp(`/sections/${productSection}$`));
  await expect(
    visitor.getByRole("heading", { level: 1, name: productHeading }),
  ).toBeVisible();
  await expect(visitor).toHaveTitle(new RegExp(productHeading));
  await expect(
    visibleMain(visitor).getByText("何度も買われています"),
  ).toBeVisible();
  const all = visibleMain(visitor)
    .getByRole("listitem")
    .filter({ hasText: new RegExp(`商品\\d番${mark}`) });
  await expect(all).toHaveCount(9);
  await expect(visibleMain(visitor).getByText(`下書き${mark}`)).toHaveCount(0);
  await all
    .filter({ hasText: `商品9番${mark}` })
    .getByRole("link")
    .click();
  await expect(visitor).toHaveURL(new RegExp(`/products/${productIds[8]}$`));

  // 管理者が、セクションの順を変えると、トップページの順も変わる。
  await signInAsAdmin(page, staff);
  await page.goto("/admin/home-sections");
  const rows = visibleMain(page)
    .getByRole("list", { name: "セクション" })
    .getByRole("listitem")
    .filter({ hasText: mark });
  await expect(rows).toHaveText([
    new RegExp(`^${productHeading}商品・10件`),
    new RegExp(`^${producerHeading}森びと・1件`),
  ]);
  // 下書きの商品が1件あるため、出ていない件数が示される。
  await expect(rows.first()).toContainText(
    "1件は、公開されていないため、トップページに出ていません。",
  );
  const producerHandle = visibleMain(page).getByRole("button", {
    name: `「${producerHeading}」の順番を変える`,
  });
  // ほかのセクションも並ぶため、知らせに出る件数と位置は、今の一覧から数える。
  const sectionNames = await visibleMain(page)
    .getByRole("list", { name: "セクション" })
    .getByRole("listitem")
    .allTextContents();
  const producerIndex = sectionNames.findIndex((text) =>
    text.startsWith(producerHeading),
  );
  await liftAndMoveWithKeyboard(page, producerHandle, "ArrowUp", [
    `${sectionNames.length}件のうち${producerIndex}番目です。`,
  ]);
  await dropWithKeyboard(page);
  await expect(rows).toHaveText([
    new RegExp(`^${producerHeading}`),
    new RegExp(`^${productHeading}`),
  ]);
  // 動かした順は、保存が終わる前に画面に出る。保存の間は、つまみを押せないため、押せるようになるのを待つ。
  await expect(producerHandle).toBeEnabled();
  await visitor.goto("/");
  await expect(homeSection(visitor, productHeading)).toBeVisible();
  const moved = await visibleMain(visitor)
    .getByRole("heading", { level: 2 })
    .allTextContents();
  expect(moved.indexOf(producerHeading)).toBeLessThan(
    moved.indexOf(productHeading),
  );

  // 行を押すと、編集の画面が開く。商品の候補には、価格と森びとの名前が出て、すでに入っている商品は「追加済み」と出る。
  await rows.filter({ hasText: productHeading }).getByRole("link").click();
  await expect(
    page.getByRole("heading", { level: 1, name: "セクションの編集" }),
  ).toBeVisible();
  await expect(
    visibleMain(page).getByText("並べるもの: 商品", { exact: false }),
  ).toBeVisible();
  // 下書きの商品には、トップページに出ていないことが示される。
  await expect(
    visibleMain(page)
      .getByRole("list", { name: "並べる商品" })
      .getByRole("listitem")
      .filter({ hasText: `下書き${mark}` }),
  ).toContainText("公開されていないため、トップページに出ていません。");
  await visibleMain(page).getByLabel("名前で検索する").fill(`商品9番${mark}`);
  await visibleMain(page)
    .getByRole("button", { name: "検索", exact: true })
    .click();
  const candidate = visibleMain(page)
    .getByRole("list", { name: "追加の候補" })
    .getByRole("listitem");
  await expect(candidate).toHaveCount(1);
  await expect(candidate).toContainText(`商品9番${mark}`);
  await expect(candidate).toContainText(`¥1,000・商品の店${mark}`);
  await expect(candidate).toContainText("追加済み");

  await visitorContext.close();
});

test("記録にないセクションのページは、見つからないと示す", async ({ page }) => {
  for (const path of [`/sections/${randomUUID()}`, "/sections/not-a-uuid"]) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: "ページが見つかりません" }),
    ).toBeVisible();
  }
});

// トップページのカルーセル。
function homeCarousel(page: Page): Locator {
  return visibleMain(page).getByRole("region", {
    name: "おすすめ",
    exact: true,
  });
}

test("ログインしていない人は、カルーセルの画面を開けず、管理者の入口へ移る(AUTH-008)", async ({
  page,
}) => {
  for (const path of [
    "/admin/home-carousel",
    "/admin/home-carousel/new",
    `/admin/home-carousel/${randomUUID()}`,
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/login$/);
  }
});

test("スタッフが、カルーセルの画像を登録し、並べ替え、編集し、削除する。トップページのいちばん上に、決めた順に出て、押すと、決めたページが開く(FR-342〜FR-345)", async ({
  page,
  browser,
}) => {
  // カルーセルは、サイトに1つの並びである。前の実行で残った画像があると、枚数と順が変わるため、始める前に消す。
  await deleteAllHomeCarouselSlides();
  const db = createTestSupabase();
  const staff = await createStaff(db, { password });
  const mark = randomUUID().slice(0, 8);
  const firstHeading = `とうもろこし${mark}`;
  const secondHeading = `そば打ち${mark}`;

  // 画像が1枚もない間は、トップページにカルーセルを出さない。
  const visitorContext = await browser.newContext();
  const visitor = await visitorContext.newPage();
  await visitor.goto("/");
  await expect(
    visibleMain(visitor).getByRole("heading", { name: "新しい商品" }),
  ).toBeVisible();
  await expect(homeCarousel(visitor)).toHaveCount(0);

  await signInAsAdmin(page, staff);
  await clickInAdminMenu(page, "トップページの設定");
  await clickSettingRow(page, "カルーセル");
  await expect(
    page.getByRole("heading", { level: 1, name: "トップページのカルーセル" }),
  ).toBeVisible();
  await expect(
    visibleMain(page).getByText("画像は、まだありません。", { exact: false }),
  ).toBeVisible();
  await visibleMain(page).getByRole("link", { name: "画像を登録する" }).click();
  await expect(page).toHaveURL(/\/admin\/home-carousel\/new$/);

  // 何も入れずに送ると、登録されず、入れていない項目が示される。
  const register = visibleMain(page).getByRole("button", {
    name: "画像を登録する",
  });
  await register.click();
  await expect(
    visibleMain(page)
      .getByRole("alert")
      .filter({ hasText: "入力していない必須の項目が3つあります。" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/home-carousel\/new$/);

  // 写真でないファイルは加えず、理由を示す。
  const photoInput = visibleMain(page).getByLabel("画像", { exact: true });
  await photoInput.setInputFiles({
    name: "memo.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("memo"),
  });
  await expect(
    visibleMain(page).getByText("「memo.txt」は、写真として読み込めません。", {
      exact: false,
    }),
  ).toBeVisible();

  // 画像を選ぶと、その場で送る。見出しと一言を入れると、トップページでの見え方に、すぐに出る。
  const photo = await createPhotoWithLocation(page, {
    width: 800,
    height: 600,
    color: "#3f7a1d",
  });
  await photoInput.setInputFiles({
    name: "corn.jpg",
    mimeType: "image/jpeg",
    buffer: photo,
  });
  await expect(
    visibleMain(page).getByText("別の画像に差し替える"),
  ).toBeVisible();
  await visibleMain(page)
    .getByLabel("見出し", { exact: true })
    .fill(firstHeading);
  await visibleMain(page).getByLabel("見出しの下の一言").fill("朝どれです");
  const preview = visibleMain(page).getByRole("group", {
    name: "トップページでの見え方",
  });
  await expect(preview).toContainText(firstHeading);
  await expect(preview).toContainText("朝どれです");

  // ほかのサイトのページは、移る先に指定できない。
  const link = visibleMain(page).getByLabel("押したときに開くページ");
  await link.fill("https://example.com/products");
  await register.click();
  await expect(
    visibleMain(page).getByText(
      "このサイトの中のページのアドレスを入れてください。",
      { exact: false },
    ),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/home-carousel\/new$/);

  await link.fill("/products");
  await register.click();
  await expect(page).toHaveURL(/\/admin\/home-carousel\?result=created$/);
  await expect(
    visibleMain(page).getByText("画像を登録しました。"),
  ).toBeVisible();

  // 2枚目を登録する。
  await visibleMain(page).getByRole("link", { name: "画像を登録する" }).click();
  await expect(page).toHaveURL(/\/admin\/home-carousel\/new$/);
  await visibleMain(page).getByLabel("画像", { exact: true }).setInputFiles({
    name: "soba.jpg",
    mimeType: "image/jpeg",
    buffer: photo,
  });
  await expect(
    visibleMain(page).getByText("別の画像に差し替える"),
  ).toBeVisible();
  await visibleMain(page)
    .getByLabel("見出し", { exact: true })
    .fill(secondHeading);
  await visibleMain(page)
    .getByLabel("押したときに開くページ")
    .fill("/producers");
  await visibleMain(page)
    .getByRole("button", { name: "画像を登録する" })
    .click();
  await expect(page).toHaveURL(/\/admin\/home-carousel\?result=created$/);
  const rows = visibleMain(page)
    .getByRole("list", { name: "カルーセルの画像" })
    .getByRole("listitem");
  await expect(rows).toHaveText([
    new RegExp(`^${firstHeading}`),
    new RegExp(`^${secondHeading}`),
  ]);

  // トップページのいちばん上に、登録した順に出る。画像は、ファイルの保存から読めて、押すと、決めたページが開く。
  await visitor.goto("/");
  const carousel = homeCarousel(visitor);
  await expect(carousel).toBeVisible();
  const slides = carousel.getByRole("link");
  await expect(slides).toHaveText([
    new RegExp(`^${firstHeading}朝どれです$`),
    new RegExp(`^${secondHeading}$`),
  ]);
  await expect(slides.first()).toHaveAttribute("href", "/products");
  await expect(slides.nth(1)).toHaveAttribute("href", "/producers");
  await expect
    .poll(() =>
      slides
        .first()
        .locator("img")
        .evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBeGreaterThan(0);
  // カルーセルは、ページの見出しの並び(セクション、新しい商品)より上にある。
  const carouselTop = (await carousel.boundingBox())!.y;
  const newProductsTop = (await visibleMain(visitor)
    .getByRole("heading", { name: "新しい商品" })
    .boundingBox())!.y;
  expect(carouselTop).toBeLessThan(newProductsTop);
  // 「止める」のボタンと、画像の下の点は、置かない。読み上げと Tab の順に入る操作は、画像のリンクだけである。
  await expect(carousel.getByRole("button")).toHaveCount(0);
  // 5秒ごとに、次の画像へ送られ、2枚目が、今の1枚になる。今の1枚の印(aria-current)は、リンクではなく、並びの項目に付く。
  const items = carousel.getByRole("listitem");
  await expect(items.nth(1)).toHaveAttribute("aria-current", "true", {
    timeout: 15_000,
  });
  // 見る人が、矢印で自分で送ったあとは、マウスを外しても、自動では送られない。
  await carousel.locator("button").first().click();
  await expect(items.nth(0)).toHaveAttribute("aria-current", "true");
  await visitor.mouse.move(640, 700);
  await visitor.waitForTimeout(6_500);
  await expect(items.nth(0)).toHaveAttribute("aria-current", "true");
  await slides.nth(1).click();
  await expect(visitor).toHaveURL(/\/producers$/);

  // 並べ替えると、トップページの順が変わる。
  const secondHandle = visibleMain(page).getByRole("button", {
    name: `「${secondHeading}」の順番を変える`,
  });
  await liftAndMoveWithKeyboard(page, secondHandle, "ArrowUp", [
    "2件のうち1番目です。",
  ]);
  await dropWithKeyboard(page);
  await expect(rows).toHaveText([
    new RegExp(`^${secondHeading}`),
    new RegExp(`^${firstHeading}`),
  ]);
  // 動かした順は、保存が終わる前に画面に出る。保存の間は、つまみを押せないため、押せるようになるのを待つ。
  await expect(secondHandle).toBeEnabled();
  await visitor.goto("/");
  await expect(homeCarousel(visitor).getByRole("link")).toHaveText([
    new RegExp(`^${secondHeading}$`),
    new RegExp(`^${firstHeading}朝どれです$`),
  ]);

  // 行を押すと、編集の画面が開く。見出しと移る先を変えて保存すると、トップページに出る。
  await rows.filter({ hasText: firstHeading }).getByRole("link").click();
  await expect(
    page.getByRole("heading", { level: 1, name: "カルーセルの画像の編集" }),
  ).toBeVisible();
  const editedHeading = `甘いとうもろこし${mark}`;
  await visibleMain(page)
    .getByLabel("見出し", { exact: true })
    .fill(editedHeading);
  await visibleMain(page)
    .getByLabel("押したときに開くページ")
    .fill("/producers?from=carousel");
  await visibleMain(page)
    .getByRole("button", { name: "変更を保存する" })
    .click();
  await expect(
    visibleMain(page)
      .getByRole("status")
      .filter({ hasText: "変更を保存しました。" }),
  ).toBeVisible();
  await visitor.goto("/");
  const edited = homeCarousel(visitor)
    .getByRole("link")
    .filter({ hasText: editedHeading });
  await expect(edited).toHaveAttribute("href", "/producers?from=carousel");

  // 削除は、確認のあとに行う。キャンセルすると、削除しない。
  await visibleMain(page)
    .getByRole("button", { name: "この画像を削除する" })
    .click();
  const confirmation = visibleMain(page).getByRole("group", {
    name: `「${editedHeading}」の削除の確認`,
  });
  await confirmation.getByRole("button", { name: "キャンセル" }).click();
  await expect(confirmation).toHaveCount(0);
  await visibleMain(page)
    .getByRole("button", { name: "この画像を削除する" })
    .click();
  await confirmation.getByRole("button", { name: "削除する" }).click();
  await expect(page).toHaveURL(/\/admin\/home-carousel\?result=deleted$/);
  await expect(
    visibleMain(page).getByText("画像を削除しました。"),
  ).toBeVisible();
  await expect(rows).toHaveText([new RegExp(`^${secondHeading}`)]);
  await visitor.goto("/");
  await expect(homeCarousel(visitor).getByRole("link")).toHaveText([
    new RegExp(`^${secondHeading}$`),
  ]);
  // 1枚だけのときは、送る操作(矢印)を出さない。
  await expect(homeCarousel(visitor).locator("button")).toHaveCount(0);

  // 残りの1枚も削除すると、トップページから、カルーセルがなくなる(ほかのテストに、画像を残さない)。
  await rows.getByRole("link").click();
  await visibleMain(page)
    .getByRole("button", { name: "この画像を削除する" })
    .click();
  await visibleMain(page)
    .getByRole("group", { name: `「${secondHeading}」の削除の確認` })
    .getByRole("button", { name: "削除する" })
    .click();
  await expect(page).toHaveURL(/\/admin\/home-carousel\?result=deleted$/);
  await visitor.goto("/");
  await expect(
    visibleMain(visitor).getByRole("heading", { name: "新しい商品" }),
  ).toBeVisible();
  await expect(homeCarousel(visitor)).toHaveCount(0);

  await visitorContext.close();
});

test("記録にないカルーセルの画像の編集の画面は、見つからないと示す", async ({
  page,
}) => {
  const db = createTestSupabase();
  const staff = await createStaff(db, { password });
  await signInAsAdmin(page, staff);
  await page.goto(`/admin/home-carousel/${randomUUID()}`);
  await expect(
    page.getByRole("heading", { name: "ページが見つかりません" }),
  ).toBeVisible();
});
