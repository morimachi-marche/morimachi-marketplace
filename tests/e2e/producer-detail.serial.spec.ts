import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

import { expect, type Page, test } from "@playwright/test";

import { createLinkToken } from "@/modules/account/link-token";

import {
  type Admin,
  createMember,
  createStaff,
  replaceOwner,
  uniqueEmail,
} from "../support/account-fixtures";
import {
  clickInAdminMenu,
  clickSettingRow,
  enrollFirstFactor,
  linkTokenSecret,
  logInAsMember,
} from "../support/e2e-member";
import {
  addProducerPageHideNotice,
  clearShopApplications,
  clearStripePaymentsStopped,
  createProducer,
  removeProducerRole,
  reportPageHideFix,
  setProducerLegalNotice,
  setProducerPage,
  setStripeAccountState,
  setStripePaymentsStoppedAt,
} from "../support/producer-fixtures";
import {
  addProductHideNotice,
  addProductReport,
  clearHideFixReports,
  clearProductChecks,
  clearProductReports,
  createProduct,
  reportProductHideFix,
} from "../support/product-fixtures";
import {
  createTestAnonClient,
  createTestSupabase,
  openTestDatabase,
} from "../support/supabase";

// 生産者の一覧(SCR-047)から生産者の詳細(SCR-048)を開き、オーナーがアプリケーション手数料の率を変える流れと、
// 管理者が運賃表を取り込む流れ(SCR-050。FR-029)を、本番と同じビルドで、画面から確かめる(基本設計書の TST-003)。
// 管理者のダッシュボード(SCR-046)の、Stripe が支払いの受け付けを止めている生産者の件数(FR-136。Issue #484)も、ここで確かめる。
// 新しく公開した商品の確認と、気づいた点を森びとに伝える流れ(Issue #466)も、ダッシュボードの件数を使うため、ここで確かめる。
// 公開停止の修正の報告があった商品と、森びとのページの件数(Issue #478)も、ここで確かめる。
// お客さんが商品を報告し、森びとが答え、管理者が対応済みにする流れ(Issue #465)も、ダッシュボードの件数を使うため、ここで確かめる。
// 出店の案内のページから申し込み、管理者が招待を送る流れ(Issue #434)も、ダッシュボードの件数を使うため、ここで確かめる。
// オーナーは1人だけで、運賃表とダッシュボードの件数もサイトに1つだけのため、このファイルは、ほかの E2E テストが終わってから動かす
// (playwright.config.ts の chromium-serial。TST-023)。ファイルの中のテストも、順に動かす。
// Next.js は、前に開いたページを見えない状態で残すため、登録の情報の値は、詳細のページの項目(dd)から探す。

test.describe.configure({ mode: "serial" });
test.use({ actionTimeout: 10_000 });

const password = "correct-horse-battery";

// 管理者の入口でログインし、手段を登録するためのリンクから最初の手段を登録して、2段階目を終える。
// 終えたあとは、管理者の画面(SCR-046)にいる。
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

// 「森びと管理」の一覧の、その森びとの行。名前は同じことがあるため、メールアドレスで探す(Issue #497)。
function producerItem(page: Page, email: string) {
  return page
    .getByRole("main")
    .getByRole("listitem")
    .filter({ hasText: email });
}

const noName = "(表示名は、まだありません)";

test("オーナーは、生産者の一覧から詳細を開き、率を変え、変えた記録を見られる(FR-015、FR-196、FR-279)", async ({
  page,
}) => {
  const db = createTestSupabase();
  const owner = await replaceOwner(db, { password });
  const producer = await createProducer(db);
  const displayName = `一覧の確かめ農園 ${randomUUID()}`;
  await setProducerPage(producer.producerId, { displayName, published: false });
  await signInAsAdmin(page, owner);

  // 一覧では、名前(表示名)が見出しで、その下にメールアドレスを示す。名前を押すと、詳細に移り、上に名前を示す(Issue #497)。
  await clickInAdminMenu(page, "森びと管理");
  const item = producerItem(page, producer.email);
  await expect(item).toHaveCount(1);
  await item.getByRole("link", { name: displayName, exact: true }).click();
  await expect(page).toHaveURL(
    new RegExp(`/admin/producers/${producer.producerId}$`),
  );
  await expect(
    page.getByRole("definition").filter({ hasText: producer.email }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("main")
      .getByRole("paragraph")
      .filter({ hasText: displayName }),
  ).toBeVisible();
  await expect(page.getByText("今の率: 15%")).toBeVisible();
  await expect(page.getByText("率を変えた記録はありません。")).toBeVisible();

  const percentInput = page.getByRole("textbox", { name: "新しい率(%)" });
  const changeButton = page.getByRole("button", { name: "率を変える" });

  // 範囲の外の値は、受け付けず、入れた値を入力欄に戻す。
  await percentInput.fill("100");
  await changeButton.click();
  await expect(
    page.getByText(
      "率は、0以上100未満の数で、小数2桁までにしてください(例: 15、12.5)。",
    ),
  ).toBeVisible();
  await expect(percentInput).toHaveValue("100");

  // 率を変えると、今の率が変わり、変えた記録が、操作したオーナーとともに出る(FR-279)。
  await percentInput.fill("12.5");
  await changeButton.click();
  await expect(page).toHaveURL(/\?result=fee_rate_changed$/);
  await expect(
    page.getByText("アプリケーション手数料の率を変えました。"),
  ).toBeVisible();
  await expect(page.getByText("今の率: 12.5%")).toBeVisible();
  await expect(page.getByText("15% → 12.5%")).toBeVisible();
  await expect(page.getByText(`操作した管理者: ${owner.email}`)).toBeVisible();

  // 今の率と同じ値では、何も変えない。
  await percentInput.fill("12.5");
  await changeButton.click();
  await expect(
    page.getByText("今の率と同じため、変えていません。"),
  ).toBeVisible();
  await expect(page.getByText(/% → /)).toHaveCount(1);
});

test("スタッフは、生産者の詳細を見られるが、率を変える欄は出ない(FR-015、FR-196)", async ({
  page,
}) => {
  const db = createTestSupabase();
  const staff = await createStaff(db, { password });
  const producer = await createProducer(db);
  const removed = await createProducer(db, { removed: true });
  await setProducerLegalNotice(removed.producerId, {
    sellerName: "外れた牧場",
    postalCode: "9000001",
    prefectureCode: 47,
    addressLine: "那覇市1-1",
    phone: "0981112222",
    shippingPrefectureCode: 47,
  });
  await signInAsAdmin(page, staff);

  await page.goto(`/admin/producers/${producer.producerId}`);
  await expect(
    page.getByRole("definition").filter({ hasText: producer.email }),
  ).toBeVisible();
  await expect(page.getByText("今の率: 15%")).toBeVisible();
  await expect(
    page.getByText(
      "アプリケーション手数料の率を変えられるのは、オーナーだけです。",
    ),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "率を変える" })).toHaveCount(0);

  // 公開の情報を、まだ入れていない生産者は、そのことを示す(Issue #326)。
  const publicProfile = page.getByRole("region", { name: "公開の情報" });
  await expect(
    publicProfile
      .getByRole("definition")
      .filter({ hasText: "まだ入れていない" }),
  ).toHaveCount(8);
  // 公開の条件がそろっていない森びとのページは、準備中と示す(FR-294)。
  await expect(
    publicProfile.getByRole("definition").filter({ hasText: "準備中" }),
  ).toHaveCount(1);

  // 役割が外れた生産者も、詳細と、役割が外れた時点の表記を見られる(FR-196、TRN-041)。
  await page.goto(`/admin/producers/${removed.producerId}`);
  await expect(
    page.getByRole("definition").filter({ hasText: removed.email }),
  ).toBeVisible();
  await expect(page.getByText("役割が外れた日時")).toBeVisible();
  await expect(page.getByText("外れていない")).toHaveCount(0);
  await expect(
    publicProfile.getByRole("definition").filter({ hasText: "外れた牧場" }),
  ).toBeVisible();
  await expect(
    publicProfile
      .getByRole("definition")
      .filter({ hasText: "〒900-0001 沖縄県那覇市1-1" }),
  ).toBeVisible();
  await expect(
    publicProfile.getByRole("definition").filter({ hasText: /^沖縄県$/ }),
  ).toBeVisible();

  // 形の違う id と、記録にない生産者は、見つからないと示す。
  await page.goto("/admin/producers/not-a-uuid");
  await expect(page.getByText("この森びとは見つかりません。")).toBeVisible();
  await page.goto("/admin/producers/00000000-0000-4000-8000-000000000000");
  await expect(page.getByText("この森びとは見つかりません。")).toBeVisible();
});

test("管理者は、ダッシュボードで、Stripe が支払いの受け付けを止めている生産者の件数を見て、その生産者だけの一覧と詳細を開ける(FR-136)", async ({
  page,
}) => {
  const db = createTestSupabase();
  const staff = await createStaff(db, { password });
  await clearStripePaymentsStopped();
  // 止まった生産者(求めと期限がある)、売上の受け取りの登録をまだ終えていない生産者、止まったあとに役割が外れた生産者。
  // ダッシュボードの、商品の2つの行も、0件にする(ほかのテストが、画面から公開した商品を、確認済みにする)。
  await clearProductChecks(staff.adminId);
  await clearHideFixReports();
  await clearProductReports(staff.adminId);
  await clearShopApplications();
  const stopped = await createProducer(db);
  // 表示名がなく、表記の氏名だけがある森びと。一覧の名前に、氏名を示す(Issue #497)。
  const stoppedName = `止まった農園の氏名 ${randomUUID()}`;
  await setProducerLegalNotice(stopped.producerId, {
    sellerName: stoppedName,
    postalCode: "9000001",
    prefectureCode: 47,
    addressLine: "那覇市1-1",
    phone: "0981112222",
    shippingPrefectureCode: 47,
  });
  const notOnboarded = await createProducer(db);
  const removed = await createProducer(db, { removed: true });
  await setStripePaymentsStoppedAt(removed.producerId, new Date());
  await signInAsAdmin(page, staff);

  const main = page.getByRole("main");
  const row = main
    .getByRole("list", { name: "対応が必要なものの種類" })
    .getByRole("link", {
      name: /Stripe が支払いの受け付けを止めている森びと/,
    });

  // 止まった生産者がいないときは、0件の行と、ないことを示す。登録をまだ終えていない生産者と、役割が外れた生産者は数えない。
  await expect(row).toContainText("0件");
  await expect(row).toContainText("森びと管理");
  await expect(
    main.getByText("今、対応が必要なものはありません。"),
  ).toBeVisible();

  // 止まると、件数に入る。
  await setStripeAccountState(stopped.producerId, {
    requirementsDue: true,
    requirementsDeadline: new Date("2027-01-10T15:00:00Z"),
    paymentsEnabled: false,
  });
  await setStripePaymentsStoppedAt(
    stopped.producerId,
    new Date("2026-12-27T01:30:00Z"),
  );
  await page.reload();
  await expect(row).toContainText("1件");
  await expect(
    main.getByText("今、対応が必要なものはありません。"),
  ).toHaveCount(0);

  // 行を押すと、「森びと管理」で、止まっている生産者だけを示す。招待の欄は出さない。
  await row.click();
  await expect(page).toHaveURL(/\/admin\/producers\?filter=payments_stopped$/);
  await expect(
    main.getByRole("heading", {
      level: 2,
      name: "Stripe が支払いの受け付けを止めている森びと",
    }),
  ).toBeVisible();
  await expect(
    producerItem(page, stopped.email).getByRole("link", {
      name: stoppedName,
      exact: true,
    }),
  ).toBeVisible();
  await expect(main.getByText("止まった日時: 2026/12/27 10:30")).toBeVisible();
  await expect(producerItem(page, notOnboarded.email)).toHaveCount(0);
  await expect(producerItem(page, removed.email)).toHaveCount(0);
  await expect(
    main.getByRole("heading", { name: "森びとを招待する" }),
  ).toHaveCount(0);

  // 詳細に、止まっていることと、止まった日時、情報を出す期限を示す。
  await producerItem(page, stopped.email).getByRole("link").click();
  await expect(page).toHaveURL(
    new RegExp(`/admin/producers/${stopped.producerId}$`),
  );
  const notice = main.getByRole("note");
  await expect(notice).toContainText(
    "Stripe が、この森びとの支払いの受け付けを止めています",
  );
  await expect(notice).toContainText("この森びとの商品は、今、買えません。");
  await expect(notice).toContainText("止まった日時: 2026/12/27 10:30");
  await expect(notice).toContainText("情報を出す期限: 2027/01/11 0:00");

  // すべての生産者の一覧では、止まっている生産者に札を示し、登録をまだ終えていない生産者には示さない。
  await page.getByRole("link", { name: "森びと管理に戻る" }).click();
  await expect(page).toHaveURL(/\/admin\/producers$/);
  await expect(
    main.getByRole("heading", { name: "森びとを招待する" }),
  ).toBeVisible();
  await expect(
    producerItem(page, stopped.email).getByText(
      "支払いの受け付けが止まっています",
    ),
  ).toBeVisible();
  // 名前がまだない森びとは、そのことを示し、メールアドレスで見分ける(Issue #497)。
  const notOnboardedItem = producerItem(page, notOnboarded.email);
  await expect(
    notOnboardedItem.getByRole("link", { name: noName, exact: true }),
  ).toBeVisible();
  await expect(notOnboardedItem).not.toContainText(
    "支払いの受け付けが止まっています",
  );

  // 役割が外れた生産者の詳細には、止まっていることの案内を出さない。
  await page.goto(`/admin/producers/${removed.producerId}`);
  await expect(
    main.getByRole("heading", { level: 2, name: "登録の情報" }),
  ).toBeVisible();
  await expect(main.getByRole("note")).toHaveCount(0);

  // 支払いの受け付けが有効に戻ると、件数から外れる。
  await setStripePaymentsStoppedAt(stopped.producerId, null);
  await setStripeAccountState(stopped.producerId, {
    requirementsDue: false,
    requirementsDeadline: null,
    paymentsEnabled: true,
  });
  await clickInAdminMenu(page, "ダッシュボード");
  await expect(row).toContainText("0件");
});

test("管理者は、新しく公開した商品を確認し、気づいた点を森びとに伝える。森びとの画面に内容が出て、森びとが編集したあとに、管理者が確認を終えると、案内が消える(FR-116、FR-136)", async ({
  page,
  browser,
}) => {
  const db = createTestSupabase();
  const staff = await createStaff(db, { password });
  await clearStripePaymentsStopped();
  await clearProductChecks(staff.adminId);
  await clearHideFixReports();
  await clearProductReports(staff.adminId);
  await clearShopApplications();
  // 支払いの受け付けが有効な森びとと、新しく公開した、まだ確認していない商品を2つ作る。
  // Stripe のアカウントがあり、求めのない森びとにする(お知らせがないときに、ないことが出る)。
  const producer = await createProducer(db, {
    password,
    stripeAccountId: `acct_e2e${randomUUID().replaceAll("-", "").slice(0, 16)}`,
  });
  await setStripeAccountState(producer.producerId, {
    requirementsDue: false,
    requirementsDeadline: null,
    paymentsEnabled: true,
  });
  await setProducerPage(producer.producerId, {
    displayName: "確認の確かめ農園",
  });
  const word = `e2e${randomUUID().replaceAll("-", "").slice(0, 10)}`;
  const firstName = `${word} とうもろこし`;
  const secondName = `${word} たまご`;
  await createProduct(producer.producerId, {
    name: firstName,
    status: "published",
    publishedAt: new Date(Date.now() - 60 * 60 * 1000),
    adminChecked: false,
  });
  const secondId = await createProduct(producer.producerId, {
    name: secondName,
    status: "published",
    adminChecked: false,
  });
  const noteBody =
    "内容量が、名前と説明で違います。\nどちらが正しいか、ご確認ください。";

  await signInAsAdmin(page, staff);
  const main = page.getByRole("main");
  const todo = main.getByRole("list", { name: "対応が必要なものの種類" });
  const uncheckedRow = todo.getByRole("link", {
    name: /新しく公開した商品\(まだ確認していないもの\)/,
  });
  const editedRow = todo.getByRole("link", {
    name: /気づいた点を伝えたあとに、森びとが編集した商品/,
  });

  // ダッシュボードに、まだ確認していない商品の件数が出る。行を押すと、「商品管理」で、その商品だけを示す。
  await expect(uncheckedRow).toContainText("2件");
  await expect(uncheckedRow).toContainText("商品管理");
  await expect(editedRow).toContainText("0件");
  await expect(
    main.getByText("今、対応が必要なものはありません。"),
  ).toHaveCount(0);
  await uncheckedRow.click();
  await expect(page).toHaveURL(/\/admin\/products\?filter=unchecked$/);
  await expect(
    main.getByRole("heading", { level: 2, name: "新しく公開した商品(2)" }),
  ).toBeVisible();
  await expect(
    main.getByRole("link", { name: "商品管理のすべてを見る" }),
  ).toBeVisible();
  await expect(main.getByRole("search")).toHaveCount(0);
  const unchecked = main.getByRole("list", { name: "新しく公開した商品" });
  // 公開した日時の古い順に並ぶ。
  await expect(unchecked.getByRole("listitem")).toHaveCount(2);
  await expect(unchecked.getByRole("listitem").first()).toContainText(
    firstName,
  );
  await expect(unchecked.getByRole("listitem").first()).toContainText(
    "森びと: 確認の確かめ農園",
  );

  // 1つ目の商品を開き、「確認した」を押すと、並びから外れる。
  await unchecked.getByRole("link", { name: new RegExp(firstName) }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "商品の詳細" }),
  ).toBeVisible();
  await expect(
    main.getByText("新しく公開した商品です。まだ確認していません。"),
  ).toBeVisible();
  await main.getByRole("button", { name: "確認した" }).click();
  await expect(page).toHaveURL(/\/admin\/products\?result=checked$/);
  await expect(
    page.getByRole("status").filter({ hasText: "商品を確認済みにしました。" }),
  ).toBeVisible();
  await expect(unchecked.getByRole("listitem")).toHaveCount(1);
  await expect(unchecked).not.toContainText(firstName);

  // 2つ目の商品を開く。内容を入れないと、気づいた点を伝えられない。
  await unchecked.getByRole("link", { name: new RegExp(secondName) }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/products/${secondId}$`));
  await main.getByRole("button", { name: "森びとに伝える" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "内容を入力してください。" }),
  ).toBeVisible();

  // 内容を入れて伝えると、記録が出て、商品は確認済みになる。森びとへの通知が、1件記録される。
  await main.getByLabel("気づいた点").fill(noteBody);
  await main.getByRole("button", { name: "森びとに伝える" }).click();
  await expect(page).toHaveURL(/\?result=note_sent$/);
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "気づいた点を、森びとに伝えました。" }),
  ).toBeVisible();
  await expect(
    main.getByText("気づいた点を、森びとに伝えています"),
  ).toBeVisible();
  await expect(
    main.getByText("どちらが正しいか、ご確認ください。"),
  ).toBeVisible();
  await expect(
    main.getByRole("button", { name: "森びとに伝える" }),
  ).toHaveCount(0);
  const notifications = await db
    .from("sent_notifications")
    .select("id")
    .eq("kind", "product_admin_note")
    .eq("recipient_producer_id", producer.producerId);
  expect(notifications.error).toBeNull();
  expect(notifications.data).toHaveLength(1);

  // ダッシュボードの件数は、どちらも0件になる(伝えた商品は、森びとが編集するまで、数えない)。
  await clickInAdminMenu(page, "ダッシュボード");
  await expect(uncheckedRow).toContainText("0件");
  await expect(editedRow).toContainText("0件");
  await expect(
    main.getByText("今、対応が必要なものはありません。"),
  ).toBeVisible();

  // 森びとの「お知らせ」のページに、気づいた点が届いている商品が、1行で出る。内容は、ここには出ない。
  const producerContext = await browser.newContext();
  const producerPage = await producerContext.newPage();
  await logInAsMember(producerPage, producer.email, password);
  await expect(producerPage).toHaveURL(/\/second-factor(\?|$)/);
  await enrollFirstFactor(producerPage, producer.email);
  await producerPage.goto("/producer");
  const producerMain = producerPage.getByRole("main");
  const noticeRows = producerMain.getByRole("list", {
    name: "気づいた点が届いている商品",
  });
  await expect(noticeRows.getByRole("listitem")).toHaveCount(1);
  await expect(
    producerMain.getByText("今、お知らせはありません。"),
  ).toHaveCount(0);
  await expect(
    producerMain.getByText("どちらが正しいか、ご確認ください。"),
  ).toHaveCount(0);

  // 行を押すと、商品を編集する画面に、内容と、修正するかどうかは森びとが決めることが出る。
  await noticeRows.getByRole("link", { name: secondName }).click();
  await expect(producerPage).toHaveURL(
    new RegExp(`/producer/products/${secondId}$`),
  );
  const editNote = producerMain.getByRole("note").filter({
    hasText: "森町マルシェから、気づいた点が届いています",
  });
  await expect(editNote).toContainText("どちらが正しいか、ご確認ください。");
  await expect(editNote).toContainText(
    "修正するかどうかは、あなたが決めてください。",
  );

  // 森びとが、商品を編集して保存する。商品の一覧の、その商品にも、内容が出ている。
  await producerMain
    .getByRole("textbox", { name: "商品の名前" })
    .fill(`${secondName} 6個`);
  await producerMain.getByRole("button", { name: "変更を保存する" }).click();
  await expect(producerMain.getByText("変更を保存しました。")).toBeVisible();
  await producerPage.goto("/producer/products");
  await expect(
    producerPage
      .getByRole("main")
      .getByRole("note")
      .filter({ hasText: "森町マルシェから、気づいた点が届いています" }),
  ).toHaveCount(1);

  // 管理者のダッシュボードに、森びとが編集した商品の件数が出る。行を押すと、「商品管理」で、森びとが編集した商品だけを示す。
  await page.reload();
  await expect(editedRow).toContainText("1件");
  await editedRow.click();
  await expect(page).toHaveURL(/\/admin\/products\?filter=edited$/);
  await expect(
    main.getByRole("heading", {
      level: 2,
      name: "気づいた点を伝えたあとに、森びとが編集した商品(1)",
    }),
  ).toBeVisible();
  const noted = main.getByRole("list", { name: "気づいた点を伝えた商品" });
  const notedItem = noted
    .getByRole("listitem")
    .filter({ hasText: `${secondName} 6個` });
  await expect(noted.getByRole("listitem")).toHaveCount(1);
  await expect(notedItem).toContainText("森びとが、伝えたあとに編集しました");
  await expect(notedItem).toContainText("どちらが正しいか、ご確認ください。");

  // 商品を開いて「確認した」を押すと終わり、並びから外れる。
  await notedItem.getByRole("link").click();
  await expect(
    main.getByText("森びとが、伝えたあとに商品を編集しました"),
  ).toBeVisible();
  await main.getByRole("button", { name: "確認した" }).click();
  await expect(page).toHaveURL(/\/admin\/products\?result=note_closed$/);
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "気づいた点の確認を終えました。" }),
  ).toBeVisible();
  await expect(
    main.getByText("気づいた点を伝えて、確認を待っている商品はありません。"),
  ).toBeVisible();

  // 森びとの画面の案内は、消える。
  await producerPage.reload();
  await expect(
    producerPage
      .getByRole("main")
      .getByRole("note")
      .filter({ hasText: "森町マルシェから、気づいた点が届いています" }),
  ).toHaveCount(0);
  await producerPage.goto("/producer");
  await expect(
    producerPage.getByRole("main").getByText("今、お知らせはありません。"),
  ).toBeVisible();

  // 商品の詳細には、確認済みであることと、伝えた記録が残る。森びとの商品の画面には、確認したことは出ない。
  await page.goto(`/admin/products/${secondId}`);
  await expect(main.getByText(/^確認済み\(/)).toBeVisible();
  await expect(
    main.getByRole("heading", { level: 3, name: "気づいた点を伝えた記録" }),
  ).toBeVisible();
  await expect(main.getByText(`伝えた管理者: ${staff.email}`)).toBeVisible();
  await producerContext.close();
});

test("ダッシュボードに、公開停止の修正の報告があった商品と、森びとのページの件数が出る。行を押すと、その商品と森びとだけを示す(Issue #478。FR-136)", async ({
  page,
}) => {
  const db = createTestSupabase();
  const staff = await createStaff(db, { password });
  await clearStripePaymentsStopped();
  await clearProductChecks(staff.adminId);
  await clearHideFixReports();
  await clearProductReports(staff.adminId);
  await clearShopApplications();
  // 報告のある商品(公開停止が2件)、報告のない公開停止の商品、役割が外れた森びとの、報告のある商品。
  const producer = await createProducer(db);
  const other = await createProducer(db);
  const removed = await createProducer(db);
  const word = randomUUID().slice(0, 8);
  const reportedName = `${word} 報告のある商品`;
  const reportedId = await createProduct(producer.producerId, {
    name: reportedName,
    status: "published",
  });
  const waitingName = `${word} 報告のない商品`;
  const waitingId = await createProduct(producer.producerId, {
    name: waitingName,
    status: "published",
  });
  const removedName = `${word} 役割が外れた森びとの商品`;
  const removedId = await createProduct(removed.producerId, {
    name: removedName,
    status: "published",
  });
  for (const reason of ["1件目の理由", "2件目の理由"]) {
    await addProductHideNotice(
      db,
      {
        productId: reportedId,
        producerId: producer.producerId,
        name: reportedName,
      },
      { action: "hidden", reason },
    );
  }
  await addProductHideNotice(
    db,
    {
      productId: waitingId,
      producerId: producer.producerId,
      name: waitingName,
    },
    { action: "hidden", reason: "報告のない理由" },
  );
  await addProductHideNotice(
    db,
    { productId: removedId, producerId: removed.producerId, name: removedName },
    { action: "hidden", reason: "役割が外れた森びとの理由" },
  );
  // ページは、報告のある森びと、報告のない公開停止の森びと、役割が外れた、報告のある森びと。
  for (const item of [producer, other, removed]) {
    await addProducerPageHideNotice(db, item.producerId, {
      action: "hidden",
      reason: "ページの理由",
    });
  }
  // 道具は、記録だけを作るため、ページを公開停止の状態にする(「ページを公開停止中」の札は、ページの状態から示す)。
  const sql = openTestDatabase();
  try {
    await sql`
      update public.producer_pages
      set hidden_at = now()
      where producer_id in ${sql([producer.producerId, other.producerId, removed.producerId])}
    `;
  } finally {
    await sql.end();
  }

  await signInAsAdmin(page, staff);
  const main = page.getByRole("main");
  const todo = main.getByRole("list", { name: "対応が必要なものの種類" });
  const productRow = todo.getByRole("link", {
    name: /公開停止の修正の報告があった商品/,
  });
  const pageRow = todo.getByRole("link", {
    name: /公開停止の修正の報告があった森びとのページ/,
  });

  // 報告がないときは、0件の行と、ないことを示す。
  await expect(productRow).toContainText("0件");
  await expect(productRow).toContainText("商品管理");
  await expect(pageRow).toContainText("0件");
  await expect(pageRow).toContainText("森びと管理");
  await expect(
    main.getByText("今、対応が必要なものはありません。"),
  ).toBeVisible();

  // 報告があると、件数に入る。公開停止の件数ではなく、商品と森びとで数える。役割が外れた森びとは、数えない。
  const reportedAt = new Date("2026-12-29T03:10:00Z");
  await reportProductHideFix(reportedId, reportedAt);
  await reportProductHideFix(removedId, reportedAt);
  await reportPageHideFix(producer.producerId, reportedAt);
  await reportPageHideFix(removed.producerId, reportedAt);
  await removeProducerRole(removed.producerId);
  await page.reload();
  await expect(productRow).toContainText("1件");
  await expect(pageRow).toContainText("1件");
  await expect(
    main.getByText("今、対応が必要なものはありません。"),
  ).toHaveCount(0);

  // 商品の行を押すと、「商品管理」で、報告のあった商品だけを示す。商品ごとに、報告の表示は1つだけである。
  await productRow.click();
  await expect(page).toHaveURL(/\/admin\/products\?filter=fix_reported$/);
  await expect(
    main.getByRole("heading", {
      level: 2,
      name: "公開停止の修正の報告があった商品(1)",
    }),
  ).toBeVisible();
  const reportedItems = main
    .getByRole("list", { name: "公開停止の修正の報告があった商品" })
    .locator("> li");
  await expect(reportedItems).toHaveCount(1);
  await expect(reportedItems).toContainText(reportedName);
  await expect(reportedItems.getByText("修正の報告があります")).toHaveCount(1);
  await expect(reportedItems).toContainText(
    "最後に報告した日時: 2026/12/29 12:10",
  );
  await expect(main.getByText(waitingName)).toHaveCount(0);
  await expect(main.getByText(removedName)).toHaveCount(0);
  await expect(
    main.getByRole("link", { name: "商品管理のすべてを見る" }),
  ).toBeVisible();

  // ページの行を押すと、「森びと管理」で、報告のあった森びとだけを示す。
  await clickInAdminMenu(page, "ダッシュボード");
  await pageRow.click();
  await expect(page).toHaveURL(/\/admin\/producers\?filter=page_fix_reported$/);
  await expect(
    main.getByRole("heading", {
      level: 2,
      name: "ページの修正の報告があった森びと",
    }),
  ).toBeVisible();
  await expect(producerItem(page, producer.email)).toBeVisible();
  await expect(main.getByText("ページを公開停止中")).toHaveCount(1);
  await expect(producerItem(page, other.email)).toHaveCount(0);
  await expect(producerItem(page, removed.email)).toHaveCount(0);
  await expect(
    main.getByRole("heading", { name: "森びとを招待する" }),
  ).toHaveCount(0);

  // すべての森びとの一覧では、ページが公開停止の森びとにだけ、札が出る。
  await main.getByRole("link", { name: "すべての森びとを見る" }).click();
  await expect(page).toHaveURL(/\/admin\/producers$/);
  const otherItem = producerItem(page, other.email);
  await expect(otherItem).toContainText("ページを公開停止中");
  await expect(otherItem).not.toContainText("修正の報告があります");

  // 後片付け。ほかのテストの件数に、残さない。
  await clearHideFixReports();
  await clearProductReports(staff.adminId);
  await clearShopApplications();
});

test("お客さんが商品を報告すると、森びとに届く。安全に関わる報告と、期限までに答えのない報告だけが、管理者の画面に出る。対応済みにすると外れる(FR-357〜FR-361、FR-136)", async ({
  page,
  browser,
}) => {
  const db = createTestSupabase();
  const staff = await createStaff(db, { password });
  await clearStripePaymentsStopped();
  await clearProductChecks(staff.adminId);
  await clearHideFixReports();
  await clearProductReports(staff.adminId);
  await clearShopApplications();
  const producer = await createProducer(db, { password });
  await setProducerPage(producer.producerId, {
    displayName: "報告の確かめ農園",
  });
  const reporter = await createMember(db, { password });
  const word = `e2e${randomUUID().replaceAll("-", "").slice(0, 10)}`;
  const names = {
    display: `${word} とうもろこし`,
    safety: `${word} たまご`,
    late: `${word} はちみつ`,
  };
  const displayId = await createProduct(producer.producerId, {
    name: names.display,
    status: "published",
  });
  const safetyId = await createProduct(producer.producerId, {
    name: names.safety,
    status: "published",
  });
  const lateId = await createProduct(producer.producerId, {
    name: names.late,
    status: "published",
  });

  // ログインしていない人が、商品ページの下のリンクを押すと、ログインを求められ、ログインのあと、報告のページに戻る。
  const buyerContext = await browser.newContext();
  const buyerPage = await buyerContext.newPage();
  const buyerMain = buyerPage.getByRole("main");
  await buyerPage.goto(`/products/${displayId}`);
  await buyerMain
    .getByRole("link", { name: "この商品について報告する" })
    .click();
  await expect(buyerPage).toHaveURL(/\/login\?/);
  await logInAsMember(buyerPage, reporter.email, password, {
    stayOnPage: true,
  });
  await expect(buyerPage).toHaveURL(
    new RegExp(`/products/${displayId}/report$`),
  );
  await expect(buyerMain.getByText(names.display)).toBeVisible();

  // 種類と内容を入れないと、送れない。
  const send = buyerMain.getByRole("button", { name: "報告を送る" });
  await send.click();
  await expect(
    buyerMain.getByText("報告の種類を選んでください。"),
  ).toBeVisible();
  await expect(buyerMain.getByText("内容を入力してください。")).toBeVisible();

  // 送ると、受け付けたことが出る。答えが出るまで、同じ商品は、もう一度は報告できない。
  await buyerMain.getByRole("radio", { name: /表示の誤り/ }).check();
  await buyerMain
    .getByRole("textbox", { name: "内容" })
    .fill("内容量が、名前と説明で違います。");
  await send.click();
  await expect(
    buyerMain.getByRole("heading", { name: "報告を受け付けました" }),
  ).toBeVisible();
  await buyerPage.goto(`/products/${displayId}/report`);
  await expect(
    buyerMain.getByText("この商品には、あなたの報告が、すでに届いています。"),
  ).toBeVisible();
  await expect(send).toHaveCount(0);

  // 期限の前の、安全に関わらない報告は、管理者のダッシュボードの件数に入らない。
  await signInAsAdmin(page, staff);
  const main = page.getByRole("main");
  const row = main
    .getByRole("list", { name: "対応が必要なものの種類" })
    .getByRole("link", { name: /お客さんからの報告で、対応が要る商品/ });
  await expect(row).toContainText("0件");

  // 安全に関わる報告は、すぐに件数に入る。期限を過ぎて答えのない報告も入る。
  await buyerPage.goto(`/products/${safetyId}/report`);
  await buyerMain.getByRole("radio", { name: /安全に関わること/ }).check();
  await buyerMain
    .getByRole("textbox", { name: "内容" })
    .fill("アレルギーの表示がありません。");
  await send.click();
  await expect(
    buyerMain.getByRole("heading", { name: "報告を受け付けました" }),
  ).toBeVisible();
  await addProductReport({
    productId: lateId,
    producerId: producer.producerId,
    name: names.late,
    reporterMemberId: reporter.memberId,
    kind: "display",
    body: "写真のラベルと、内容量が違います。",
    reportedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
  });
  await page.reload();
  await expect(row).toContainText("2件");

  // 行を押すと、対応が要る商品だけを示す。安全に関わる報告がある商品が、先に並ぶ。
  await row.click();
  await expect(page).toHaveURL(/\/admin\/products\?filter=reported$/);
  await expect(
    main.getByRole("heading", { level: 2, name: "対応が要る商品(2)" }),
  ).toBeVisible();
  const reported = main.getByRole("list", {
    name: "対応が要る商品",
    exact: true,
  });
  const links = reported.getByRole("link");
  await expect(links).toHaveCount(2);
  await expect(links.nth(0)).toContainText(names.safety);
  await expect(links.nth(0)).toContainText("森びと: 報告の確かめ農園");
  await expect(links.nth(1)).toContainText(names.late);
  await expect(reported).toContainText("アレルギーの表示がありません。");
  await expect(reported).toContainText("森びとは、答えていません");
  await expect(reported).not.toContainText(names.display);

  // 森びとの「お知らせ」に、答えていない報告が、1件につき1行で出る。内容と、だれが報告したかは出ない。
  const producerContext = await browser.newContext();
  const producerPage = await producerContext.newPage();
  await logInAsMember(producerPage, producer.email, password);
  await expect(producerPage).toHaveURL(/\/second-factor(\?|$)/);
  await enrollFirstFactor(producerPage, producer.email);
  await producerPage.goto("/producer");
  const producerMain = producerPage.getByRole("main");
  const notices = producerMain.getByRole("list", {
    name: "まだ答えていない報告",
  });
  await expect(notices.getByRole("listitem")).toHaveCount(3);
  // 答える期限の早い順に並ぶ。
  await expect(notices.getByRole("listitem").first()).toContainText(names.late);
  await expect(notices.getByRole("listitem").first()).toContainText(
    "答える期限を過ぎています",
  );
  await expect(notices).not.toContainText("内容量が、名前と説明で違います。");

  // 「問題ありません」と答えるには、理由が要る。答えると、「お知らせ」の行が消える。
  await notices.getByRole("link", { name: new RegExp(names.display) }).click();
  await expect(producerPage).toHaveURL(/\/producer\/reports\/[0-9a-f-]+$/);
  const reportUrl = producerPage.url();
  await expect(
    producerMain.getByText("内容量が、名前と説明で違います。"),
  ).toBeVisible();
  await expect(producerMain).not.toContainText(reporter.email);
  await producerMain.getByRole("radio", { name: /問題ありません/ }).check();
  await producerMain.getByRole("button", { name: "答えを送る" }).click();
  await expect(
    producerMain.getByText("理由を入力してください。"),
  ).toBeVisible();
  await producerMain
    .getByRole("textbox", { name: "問題がない理由" })
    .fill("説明のとおりの内容量です。");
  await producerMain.getByRole("button", { name: "答えを送る" }).click();
  await expect(producerPage).toHaveURL(/\/producer\?result=report_answered$/);
  await expect(producerMain.getByText("報告に答えました。")).toBeVisible();
  await expect(notices.getByRole("listitem")).toHaveCount(2);

  // 答えた報告を開き直すと、送った答えが出て、もう一度は答えられない。
  await producerPage.goto(reportUrl);
  await expect(
    producerMain.getByText("説明のとおりの内容量です。"),
  ).toBeVisible();
  await expect(
    producerMain.getByRole("button", { name: "答えを送る" }),
  ).toHaveCount(0);

  // 管理者が、安全に関わる報告を開くと、報告した会員が分かる。「対応済み」を押すと、並びと件数から外れる。
  await links.nth(0).click();
  await expect(page).toHaveURL(new RegExp(`/admin/products/${safetyId}$`));
  const reports = main.getByRole("list", { name: "この商品への報告" });
  await expect(reports).toContainText(`報告した会員: ${reporter.email}`);
  await reports.getByRole("button", { name: "対応済み" }).click();
  await expect(page).toHaveURL(/\?result=report_closed$/);
  await expect(
    page.getByRole("status").filter({ hasText: "報告を対応済みにしました。" }),
  ).toBeVisible();
  await expect(reports).toContainText(`押した管理者: ${staff.email}`);
  await expect(reports.getByRole("button", { name: "対応済み" })).toHaveCount(
    0,
  );
  await clickInAdminMenu(page, "ダッシュボード");
  await expect(row).toContainText("1件");

  // 期限までに答えた報告は、対応が要らないが、商品の詳細で、森びとの答えとともに読める。
  await page.goto(`/admin/products/${displayId}`);
  await expect(reports).toContainText("問題ありません");
  await expect(reports).toContainText("説明のとおりの内容量です。");
  await expect(reports.getByRole("button", { name: "対応済み" })).toHaveCount(
    0,
  );
  await buyerContext.close();
  await producerContext.close();
});

test("ログインしていない人は、生産者の詳細を開けず、管理者の入口へ移る(AUTH-008)", async ({
  page,
}) => {
  const db = createTestSupabase();
  const producer = await createProducer(db);
  await page.goto(`/admin/producers/${producer.producerId}`);
  await expect(page).toHaveURL(/\/admin\/login$/);
});

// 運賃表の取り込み(SCR-050)。CSV のダウンロード、決まりに合わない CSV、中身の確かめ、取り込みを、スタッフで確かめる(FR-029)。
// 取り込みは、サイトに1つの運賃表を変えるため、終わりに、データベースに直接接続して、もとの運賃表に戻す。
test("スタッフは、運賃表を CSV でダウンロードし、直した CSV の中身を確かめてから取り込める(FR-029)", async ({
  page,
}) => {
  const db = createTestSupabase();
  const staff = await createStaff(db, { password });
  const initialCsv = readFileSync(
    "supabase/data/initial-shipping-rates.csv",
    "utf-8",
  );
  const sql = openTestDatabase();
  const [before] = await sql<
    {
      checked_on: string;
      imported_by_admin_id: string | null;
      imported_at: Date;
    }[]
  >`select checked_on::text, imported_by_admin_id, imported_at from public.shipping_rate_table`;
  try {
    await signInAsAdmin(page, staff);
    await clickInAdminMenu(page, "基本設定");
    await clickSettingRow(page, "運賃表の取り込み");
    await expect(page).toHaveURL(/\/admin\/shipping-rates$/);
    await expect(
      page.getByRole("definition").filter({ hasText: before.checked_on }),
    ).toBeVisible();

    // 今の運賃表を、取り込みと同じ形の CSV でダウンロードできる。表計算ソフトが UTF-8 と分かるよう、先頭に BOM が付く。
    const downloading = page.waitForEvent("download");
    await page
      .getByRole("link", { name: "今の運賃表を CSV でダウンロードする" })
      .click();
    const download = await downloading;
    const downloaded = readFileSync(await download.path(), "utf-8");
    expect(downloaded.startsWith("\uFEFF")).toBe(true);
    expect(downloaded.slice(1).replaceAll("\r\n", "\n")).toBe(initialCsv);

    const fileInput = page.getByLabel("CSV のファイル");
    const checkButton = page.getByRole("button", { name: "中身を確かめる" });
    const lines = initialCsv.split("\n");
    // 中部発の60サイズの行(50行目)。関東あての額(940円)を直す。
    const chubuLine = lines[49];
    expect(chubuLine.startsWith("中部,60,790,1610,1190,1060,940,")).toBe(true);

    // 額が0円の CSV は、取り込まず、行の番号とともに理由を示す。
    lines[49] = chubuLine.replace(",1060,940,", ",1060,0,");
    await fileInput.setInputFiles({
      name: "rates.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(lines.join("\n")),
    });
    await checkButton.click();
    await expect(
      page.getByText(
        "50行目: 関東あての運賃は、1〜99999の整数(円)で入れてください。",
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "この運賃表を取り込む" }),
    ).toHaveCount(0);

    // 直した CSV は、取り込む前に中身を示す。
    lines[49] = chubuLine.replace(",1060,940,", ",1060,950,");
    await fileInput.setInputFiles({
      name: "rates.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(lines.join("\n")),
    });
    await page.getByLabel("いつ確かめた運賃か").fill("2026-12-01");
    await checkButton.click();
    await expect(
      page.getByRole("heading", { name: "取り込む運賃表" }),
    ).toBeVisible();
    await expect(
      page.getByText("いつ確かめた運賃か: 2026-12-01。"),
    ).toBeVisible();
    await expect(
      page.getByRole("cell", { name: "950", exact: true }),
    ).toBeVisible();

    await page.getByRole("button", { name: "この運賃表を取り込む" }).click();
    await expect(page).toHaveURL(/\/admin\/shipping-rates\?result=imported$/);
    await expect(page.getByText("運賃表を取り込みました。")).toBeVisible();
    // 取り込んだあとは、取り込む前に示した中身とボタンを消す。
    await expect(
      page.getByRole("heading", { name: "取り込む運賃表" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "この運賃表を取り込む" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("definition").filter({ hasText: /^2026-12-01$/ }),
    ).toBeVisible();

    // 取り込んだ額は、だれでも読める運賃表に入る(FR-030)。
    const anon = createTestAnonClient();
    const { data, error } = await anon
      .from("shipping_rates")
      .select("amount")
      .eq("from_region", 7)
      .eq("to_region", 4)
      .eq("size", 60)
      .single();
    expect(error).toBeNull();
    expect(data).toEqual({ amount: 950 });
    const [recorded] = await sql<{ imported_by_admin_id: string }[]>`
      select imported_by_admin_id from public.shipping_rate_table`;
    expect(recorded.imported_by_admin_id).toBe(staff.adminId);
  } finally {
    await sql`
      update public.shipping_rates set amount = 940
      where from_region = 7 and to_region = 4 and size = 60`;
    await sql`
      update public.shipping_rate_table
      set checked_on = ${before.checked_on}::date,
          imported_by_admin_id = ${before.imported_by_admin_id},
          imported_at = ${before.imported_at}
      where id`;
    await sql.end();
  }
});

test("ログインしていない人が、出店の案内のページから申し込み、管理者が、ダッシュボードの件数から一覧を開いて、招待を送るか、招待しないかを選ぶ(FR-001、FR-136)", async ({
  page,
  browser,
}) => {
  const db = createTestSupabase();
  const staff = await createStaff(db, { password });
  await clearShopApplications();
  // 新しく出店した森びととして並ぶ、いちばん新しい森びと。
  const producer = await createProducer(db);
  const producerName = `新しい店 ${randomUUID()}`;
  await setProducerPage(producer.producerId, { displayName: producerName });

  // ログインしていない人は、別のブラウザの画面で開く。入口は、ページの下の枠である(SCR-059)。
  const visitor = await browser.newContext();
  try {
    const join = await visitor.newPage();
    join.setDefaultTimeout(10_000);
    await join.goto("/");
    await join
      .getByRole("contentinfo")
      .getByRole("link", { name: "出店について" })
      .click();
    await expect(join).toHaveURL(/\/join$/);
    const main = join.getByRole("main");
    await expect(
      main.getByRole("heading", {
        level: 1,
        name: "森町マルシェに出店しませんか",
      }),
    ).toBeVisible();
    await expect(
      main
        .getByRole("region", { name: "新しく出店した森びと" })
        .getByRole("link", { name: producerName }),
    ).toHaveAttribute("href", `/producers/${producer.producerId}`);

    // 必須の欄が空のときは、送れず、空の欄が分かる。入れた値は残る。
    const name = main.getByRole("textbox", { name: "お名前" });
    const shopName = main.getByRole("textbox", {
      name: "お店の名前、またはお仕事の内容",
    });
    const email = main.getByRole("textbox", { name: "メールアドレス" });
    const items = main.getByRole("textbox", { name: "商品やサービス" });
    const submit = main.getByRole("button", { name: "出店を申し込む" });
    await name.fill("見本 花子");
    await submit.click();
    await expect(
      main.getByText("お店の名前、またはお仕事の内容を入力してください。"),
    ).toBeVisible();
    await expect(
      main.getByText("メールアドレスを入力してください。"),
    ).toBeVisible();
    await expect(
      main.getByText("商品やサービスを入力してください。"),
    ).toBeVisible();
    await expect(main.getByText("お名前を入力してください。")).toHaveCount(0);
    await expect(name).toHaveValue("見本 花子");

    // 申し込む。1人目は招待し、2人目は招待しない。
    const invitedEmail = uniqueEmail();
    const invitedShop = `農作物の販売 ${randomUUID().slice(0, 8)}`;
    const declinedShop = `別の店 ${randomUUID().slice(0, 8)}`;
    const accepted = main.getByText("お申し込みを受け付けました。");
    await shopName.fill(invitedShop);
    await email.fill(invitedEmail);
    await items.fill("とうもろこし\n季節の野菜");
    // 送信が続いて、ファイアウォールが断ったとき(AUTH-043)は、送れなかったことを示す。
    // 「もう一度試す」で、フォームに戻れる(会員の登録の申し込みなど、ほかのフォームと同じ形)。
    await join.route("**/join", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 429, body: "Too Many Requests" })
        : route.fallback(),
    );
    await submit.click();
    await expect(
      main.getByText(
        "送信できませんでした。時間をおいて、もう一度お試しください。",
      ),
    ).toBeVisible();
    await join.unroute("**/join");
    await main.getByRole("button", { name: "もう一度試す" }).click();
    await name.fill("見本 花子");
    await shopName.fill(invitedShop);
    await email.fill(invitedEmail);
    await items.fill("とうもろこし\n季節の野菜");
    await submit.click();
    await expect(accepted).toBeVisible();
    await join.reload();
    await name.fill("見本 太郎");
    await shopName.fill(declinedShop);
    await email.fill(uniqueEmail());
    await items.fill("宿泊");
    await submit.click();
    await expect(accepted).toBeVisible();

    // 管理者。ダッシュボードの件数から、一覧を開く。
    await signInAsAdmin(page, staff);
    const admin = page.getByRole("main");
    const row = admin
      .getByRole("list", { name: "対応が必要なものの種類" })
      .getByRole("link", { name: /出店の申し込みで、まだ対応していないもの/ });
    await expect(row).toContainText("2件");
    await expect(row).toContainText("森びと管理");
    await row.click();
    await expect(page).toHaveURL(/\/admin\/producers\/applications$/);
    const open = admin.getByRole("region", {
      name: "まだ対応していない申し込み",
    });
    const handled = admin.getByRole("region", { name: "対応した申し込み" });
    // 古い順に並べ、書かれた中身を示す。
    await expect(open.getByRole("heading", { level: 3 })).toHaveText([
      invitedShop,
      declinedShop,
    ]);
    await expect(open).toContainText(invitedEmail);
    await expect(open).toContainText("季節の野菜");
    await expect(handled).toHaveCount(0);

    // 招待を送る。メールは読まず(TST-021)、送ったリンクで、招待を受ける画面が開けることを確かめる。
    await open
      .getByRole("button", { name: `${invitedShop}に招待を送る` })
      .click();
    await expect(page).toHaveURL(/\?result=invited$/);
    await expect(admin.getByText("招待を送りました。")).toBeVisible();
    await expect(open.getByRole("heading", { level: 3 })).toHaveText([
      declinedShop,
    ]);
    await expect(handled).toContainText(invitedShop);
    await expect(handled).toContainText("招待を送った");
    const { data: invitation, error } = await db
      .from("producer_invitations")
      .select("id, expiring_links(id)")
      .eq("email", invitedEmail)
      .single();
    if (error) {
      throw error;
    }
    expect(invitation.expiring_links).toHaveLength(1);
    await join.goto(
      `/producer-invitation?token=${createLinkToken(linkTokenSecret(), invitation.expiring_links[0].id)}`,
    );
    await expect(join.getByText(invitedEmail)).toBeVisible();

    // 招待しない。
    await open
      .getByRole("button", { name: `${declinedShop}を招待しない` })
      .click();
    await expect(page).toHaveURL(/\?result=declined$/);
    await expect(
      admin.getByText("まだ対応していない申し込みは、ありません。"),
    ).toBeVisible();
    // 対応した日時の新しい順に並べる。
    await expect(handled.getByRole("heading", { level: 3 })).toHaveText([
      declinedShop,
      invitedShop,
    ]);

    await clickInAdminMenu(page, "ダッシュボード");
    await expect(row).toContainText("0件");
  } finally {
    await visitor.close();
    // 後片付け。ほかのテストの件数に、残さない。
    await clearShopApplications();
  }
});

test("ログインしていない人は、出店の申し込みの一覧を開けず、管理者の入口へ移る(AUTH-008)", async ({
  page,
}) => {
  await page.goto("/admin/producers/applications");
  await expect(page).toHaveURL(/\/admin\/login$/);
});
