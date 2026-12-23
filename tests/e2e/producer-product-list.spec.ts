import { randomUUID } from "node:crypto";

import { expect, type Page, test } from "@playwright/test";

import { enrollFirstFactor, logInAsMember } from "../support/e2e-member";
import {
  createProducer,
  setStripeAccountState,
  setProducerPage,
} from "../support/producer-fixtures";
import { createProduct } from "../support/product-fixtures";
import { createTestSupabase } from "../support/supabase";

// 商品の一覧(森びとの画面。SCR-037)で、状態の札、販売の停止と再開、お客さんへの一言、コピー、ページ送り、下書きの削除、
// 保管と保管の解除を、本番と同じビルドで、画面から確かめる(基本設計書の TST-003。Issue #400、Issue #404、Issue #406)。生産者と商品は、データベースに直接作る(TST-023)。
// 書き込みの関数が、ほかの生産者の商品を書かないことは、pgTAP のテスト(supabase/tests/database/products.test.sql)で確かめる。

const password = "correct-horse-battery";

test.use({ actionTimeout: 10_000 });

// 文で探すときは、表示しているページの main の中だけを探す(Next.js は、前のページを隠したまま残すため)。
function visibleMain(page: Page) {
  return page.getByRole("main");
}

// 一覧の中の、その名前の商品のカード。
function productItem(page: Page, name: string) {
  return visibleMain(page)
    .getByRole("list", { name: "商品" })
    .getByRole("listitem")
    .filter({ has: page.getByText(name, { exact: true }) });
}

// 受け付けが有効な森びとを作り、ログインして、2段階認証の手段を登録する。
async function logInAsProducer(page: Page, paymentsEnabled: boolean) {
  const producer = await createProducer(createTestSupabase(), {
    password,
    stripeAccountId: `acct_e2e${randomUUID().replaceAll("-", "").slice(0, 16)}`,
  });
  await setStripeAccountState(producer.producerId, {
    requirementsDue: false,
    requirementsDeadline: null,
    paymentsEnabled,
  });
  await logInAsMember(page, producer.email, password);
  await expect(page).toHaveURL(/\/second-factor(\?|$)/);
  await enrollFirstFactor(page, producer.email);
  return producer;
}

test("森びとは、商品の一覧で状態の札を見て、販売を止めて再開し、商品をコピーできる(FR-033、FR-034、FR-309、FR-313)", async ({
  page,
}) => {
  const producer = await logInAsProducer(page, true);
  const base = Date.now();
  // 新しく登録したものから並ぶ。
  await createProduct(producer.producerId, {
    name: "在庫のない 卵",
    status: "published",
    stock: 0,
    unitLabel: "パック",
    createdAt: new Date(base - 4000),
  });
  await createProduct(producer.producerId, {
    name: "止めている 蕎麦粉",
    status: "published",
    stock: 0,
    salesStopped: true,
    createdAt: new Date(base - 3000),
  });
  await createProduct(producer.producerId, {
    name: "売っている おにぎり",
    status: "published",
    stock: 12,
    createdAt: new Date(base - 2000),
  });
  await createProduct(producer.producerId, {
    name: "書きかけの 釜飯",
    status: "draft",
    createdAt: new Date(base - 1000),
  });
  // ほかの森びとの公開した商品は、一覧にも件数にも入らない。
  const other = await createProducer(createTestSupabase());
  await createProduct(other.producerId, {
    name: "ほかの森びとの 茶葉",
    status: "published",
    createdAt: new Date(base),
  });

  // 森びとの画面のメニューの「商品」から開ける。
  await page.goto("/producer");
  await page
    .getByRole("navigation", { name: "森びとの画面" })
    .getByRole("link", { name: "商品", exact: true })
    .click();
  await expect(page).toHaveURL(/\/producer\/products$/);
  const main = visibleMain(page);
  await expect(
    main.getByRole("heading", { level: 1, name: "商品" }),
  ).toBeVisible();
  // 受け付けが有効なときは、注文できないことの案内を出さない。
  await expect(
    main.getByText("今は、お客さんは商品を注文できません"),
  ).toHaveCount(0);
  await expect(
    main.getByRole("link", { name: "商品を登録する" }),
  ).toHaveAttribute("href", "/producer/products/new");
  // 森びとのページが準備中の間は、シェアの代わりに、公開への案内を示す。
  const guide = main.getByRole("region", {
    name: "ページを公開すると、Instagram や LINE で知らせられます",
  });
  await expect(
    guide.getByRole("link", { name: "森びとの情報を入れて、公開する" }),
  ).toHaveAttribute("href", "/producer/profile");
  await expect(guide.getByRole("button")).toHaveCount(0);
  // ページが公開中のときは、「シェアする」と「URL をコピー」を置く(FR-309)。
  await setProducerPage(producer.producerId, { displayName: "見本農園" });
  await page.reload();
  const share = main.getByRole("region", {
    name: "あなたのページを、Instagram や LINE で知らせましょう",
  });
  await expect(share.getByRole("button", { name: "シェアする" })).toBeVisible();
  await expect(
    share.getByRole("button", { name: "URL をコピー" }),
  ).toBeVisible();
  await expect(
    share.getByRole("link", { name: "自分のページを見る" }),
  ).toHaveAttribute("href", `/producers/${producer.producerId}`);

  await expect(main.getByText("全4件", { exact: true })).toBeVisible();
  await expect(main.getByText("ほかの森びとの 茶葉")).toHaveCount(0);
  const items = main.getByRole("list", { name: "商品" }).getByRole("listitem");
  await expect(items).toHaveCount(4);
  await expect(items.nth(0)).toContainText("書きかけの 釜飯");
  await expect(items.nth(3)).toContainText("在庫のない 卵");

  // 札(FR-034 と同じ順。販売を止めていて在庫も0の商品は「販売停止中」)。数え方を添える(FR-322)。
  const draft = productItem(page, "書きかけの 釜飯");
  const selling = productItem(page, "売っている おにぎり");
  const stopped = productItem(page, "止めている 蕎麦粉");
  const soldOut = productItem(page, "在庫のない 卵");
  await expect(draft.getByText("下書き", { exact: true })).toBeVisible();
  await expect(draft.getByText("価格は未入力 ・ 在庫は未入力")).toBeVisible();
  await expect(selling.getByText("販売中", { exact: true })).toBeVisible();
  await expect(selling.getByText("¥1,000 ・ 在庫 12個")).toBeVisible();
  await expect(stopped.getByText("販売停止中", { exact: true })).toBeVisible();
  await expect(soldOut.getByText("在庫切れ", { exact: true })).toBeVisible();
  await expect(soldOut.getByText("¥1,000 ・ 在庫 0パック")).toBeVisible();

  // 下書きには、販売の停止とシェアを置かない(購入者が開けないため)。
  await expect(draft.getByRole("button", { name: "販売を止める" })).toHaveCount(
    0,
  );
  await expect(draft.getByRole("button", { name: "シェアする" })).toHaveCount(
    0,
  );
  await expect(
    selling.getByRole("button", { name: "シェアする" }),
  ).toBeVisible();
  await expect(
    selling.getByRole("button", { name: "URL をコピー" }),
  ).toBeVisible();

  // 止めている商品には、お客さんへの一言を示す。一言がないときは、ないことを示す(FR-326)。
  await expect(stopped.getByText("お客さんへの一言はありません")).toBeVisible();
  await expect(
    stopped.getByRole("button", { name: "一言を書く" }),
  ).toBeVisible();
  await expect(selling.getByRole("button", { name: "一言を書く" })).toHaveCount(
    0,
  );

  // 「販売を止める」を押すと、一言の欄を開く。キャンセルすると、止めずに閉じる。
  await selling.getByRole("button", { name: "販売を止める" }).click();
  const stopForm = selling.getByRole("form", {
    name: "「売っている おにぎり」の販売の停止",
  });
  const stopNote = stopForm.getByRole("textbox", {
    name: "お客さんへの一言(任意)",
  });
  await expect(stopNote).toBeFocused();
  await stopForm.getByRole("button", { name: "キャンセル" }).click();
  await expect(stopForm).toHaveCount(0);
  await expect(selling.getByText("販売中", { exact: true })).toBeVisible();

  // 上限を超える一言は、送れない。
  await selling.getByRole("button", { name: "販売を止める" }).click();
  await stopNote.fill("あ".repeat(41));
  await expect(stopForm.getByText("41 / 40文字(1文字多い)")).toBeVisible();
  await expect(
    stopForm.getByRole("button", { name: "販売を止める" }),
  ).toBeDisabled();

  // 一言を添えて販売を止めると、札が「販売停止中」になり、一言を示す(FR-033、FR-326)。並びは変わらない。
  await stopNote.fill("次は6月ごろに販売します");
  await stopForm.getByRole("button", { name: "販売を止める" }).click();
  await expect(
    main.getByText(
      "「売っている おにぎり」の販売を止めました。お客さんは、この商品を注文できません。",
    ),
  ).toBeVisible();
  await expect(selling.getByText("販売停止中", { exact: true })).toBeVisible();
  await expect(selling.getByText("次は6月ごろに販売します")).toBeVisible();
  await expect(items.nth(1)).toContainText("売っている おにぎり");

  // 止めている商品の一言を編集する。欄には、今の一言を初めから入れる。
  await selling.getByRole("button", { name: "一言を編集する" }).click();
  const noteForm = selling.getByRole("form", {
    name: "「売っている おにぎり」のお客さんへの一言",
  });
  const editNote = noteForm.getByRole("textbox", {
    name: "お客さんへの一言(任意)",
  });
  await expect(editNote).toHaveValue("次は6月ごろに販売します");
  await editNote.fill("冬に戻ります");
  await noteForm.getByRole("button", { name: "一言を保存する" }).click();
  await expect(
    main.getByText("「売っている おにぎり」のお客さんへの一言を保存しました。"),
  ).toBeVisible();
  await expect(selling.getByText("冬に戻ります")).toBeVisible();
  await expect(selling.getByText("販売停止中", { exact: true })).toBeVisible();

  // 一言の欄を開いたまま、別のページで販売を再開してから保存しても、商品は止まらず、一言も変わらない。
  await selling.getByRole("button", { name: "一言を編集する" }).click();
  await editNote.fill("春に戻ります");
  const otherPage = await page.context().newPage();
  await otherPage.goto("/producer/products");
  await productItem(otherPage, "売っている おにぎり")
    .getByRole("button", { name: "販売を再開する" })
    .click();
  await expect(
    visibleMain(otherPage).getByText(
      "「売っている おにぎり」の販売を再開しました。",
    ),
  ).toBeVisible();
  await otherPage.close();
  await noteForm.getByRole("button", { name: "一言を保存する" }).click();
  await expect(
    main.getByText(
      "「売っている おにぎり」は販売中です。一言は、販売を止めるときに書いてください。保存していません。",
    ),
  ).toBeVisible();
  await expect(selling.getByText("販売中", { exact: true })).toBeVisible();
  await expect(selling.getByText("春に戻ります")).toHaveCount(0);

  // 再開した商品には、一言を示さない。
  await expect(selling.getByText("冬に戻ります")).toHaveCount(0);

  // 再開しても、一言は消さない。次に止めるときは、前の一言を欄に初めから入れる。
  await selling.getByRole("button", { name: "販売を止める" }).click();
  await expect(stopNote).toHaveValue("冬に戻ります");
  await stopForm.getByRole("button", { name: "キャンセル" }).click();

  // カードを押すと、その商品を直す画面を開く。
  await stopped.getByRole("link").click();
  await expect(
    visibleMain(page).getByRole("heading", {
      level: 1,
      name: "公開中の商品を編集する",
    }),
  ).toBeVisible();
  await page.goBack();

  // コピーすると、同じ内容の下書きができ、その下書きを直す画面を開く(FR-313)。
  await productItem(page, "売っている おにぎり")
    .getByRole("button", { name: "コピーする" })
    .click();
  await expect(page).toHaveURL(
    /\/producer\/products\/[0-9a-f-]{36}\?result=copied$/,
  );
  const form = visibleMain(page);
  await expect(
    form.getByRole("heading", { level: 1, name: "下書きの商品を編集する" }),
  ).toBeVisible();
  await expect(
    form.getByText(
      "商品をコピーして、新しい下書きを作りました。内容を確かめて、公開してください。",
    ),
  ).toBeVisible();
  await expect(form.getByRole("textbox", { name: "商品の名前" })).toHaveValue(
    "売っている おにぎり",
  );

  // 一覧の先頭に、コピーした下書きが並ぶ。
  await page.goto("/producer/products");
  await expect(
    visibleMain(page).getByText("全5件", { exact: true }),
  ).toBeVisible();
  await expect(items.nth(0)).toContainText("売っている おにぎり");
  await expect(items.nth(0).getByText("下書き", { exact: true })).toBeVisible();
});

test("受け付けが止まっている森びとには、お客さんが注文できないことと、受け取りの登録への道を示す", async ({
  page,
}) => {
  await logInAsProducer(page, false);
  await page.goto("/producer/products");
  const main = visibleMain(page);
  await expect(
    main.getByText("今は、お客さんは商品を注文できません"),
  ).toBeVisible();
  await expect(
    main.getByRole("link", { name: "受け取りの登録に進む" }),
  ).toHaveAttribute("href", "/producer/onboarding");
  await expect(
    main.getByText(
      "商品は、まだありません。「商品を登録する」から登録してください。",
    ),
  ).toBeVisible();
});

test("商品が10件を超えると、ページ送りで次のページを開ける", async ({
  page,
}) => {
  const producer = await logInAsProducer(page, true);
  const base = Date.now();
  for (let index = 1; index <= 11; index += 1) {
    await createProduct(producer.producerId, {
      name: `下書き ${index}`,
      status: "draft",
      createdAt: new Date(base + index * 1000),
    });
  }

  await page.goto("/producer/products");
  const main = visibleMain(page);
  await expect(main.getByText("全11件のうち 1〜10件目")).toBeVisible();
  const items = main.getByRole("list", { name: "商品" }).getByRole("listitem");
  await expect(items).toHaveCount(10);
  await expect(items.nth(0)).toContainText("下書き 11");
  const pages = main.getByRole("navigation", { name: "ページ" });
  await expect(pages.getByText("1", { exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );

  await pages.getByRole("link", { name: "次のページ" }).click();
  await expect(page).toHaveURL(/\/producer\/products\?page=2$/);
  await expect(
    visibleMain(page).getByText("全11件のうち 11件目"),
  ).toBeVisible();
  await expect(items).toHaveCount(1);
  await expect(items.nth(0)).toContainText("下書き 1");

  // ない番号のページは、最後のページを開く。
  await page.goto("/producer/products?page=9");
  await expect(page).toHaveURL(/\/producer\/products\?page=2$/);
});

test("森びとは、下書きを確認してから削除し、公開した商品を保管して、保管を解除できる(FR-323、FR-324)", async ({
  page,
}) => {
  const producer = await logInAsProducer(page, true);
  const base = Date.now();
  await createProduct(producer.producerId, {
    name: "去年の 柿",
    status: "archived",
    createdAt: new Date(base - 3000),
  });
  await createProduct(producer.producerId, {
    name: "季節の 栗",
    status: "published",
    createdAt: new Date(base - 2000),
  });
  await createProduct(producer.producerId, {
    name: "使わない 下書き",
    status: "draft",
    createdAt: new Date(base - 1000),
  });

  await page.goto("/producer/products");
  const main = visibleMain(page);
  const tabs = main.getByRole("navigation", { name: "商品の表示" });
  // ふだんは、保管中の商品を並べない。切り替えのタブに、どちらの件数も示す。
  await expect(tabs.getByText("公開中・下書き(2)")).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(tabs.getByRole("link", { name: "保管中(1)" })).toBeVisible();
  await expect(main.getByText("全2件", { exact: true })).toBeVisible();
  await expect(main.getByText("去年の 柿")).toHaveCount(0);

  // 削除できるのは下書きだけで、保管できるのは公開した商品だけである。
  const draft = productItem(page, "使わない 下書き");
  const published = productItem(page, "季節の 栗");
  await expect(draft.getByRole("button", { name: "保管中に移す" })).toHaveCount(
    0,
  );
  await expect(published.getByRole("button", { name: "削除する" })).toHaveCount(
    0,
  );

  // 削除は、確認を示してから行う。キャンセルすると、消さない。
  await draft.getByRole("button", { name: "削除する" }).click();
  const confirm = draft.getByRole("group", {
    name: "「使わない 下書き」の削除の確認",
  });
  await expect(
    confirm.getByText("この下書きを削除しますか。元に戻せません。"),
  ).toBeVisible();
  await expect(
    confirm.getByRole("button", { name: "キャンセル" }),
  ).toBeFocused();
  await confirm.getByRole("button", { name: "キャンセル" }).click();
  await expect(confirm).toHaveCount(0);
  await draft.getByRole("button", { name: "削除する" }).click();
  await confirm.getByRole("button", { name: "削除する" }).click();
  await expect(main.getByText("下書きを削除しました。")).toBeVisible();
  await expect(main.getByText("使わない 下書き")).toHaveCount(0);
  await expect(tabs.getByText("公開中・下書き(1)")).toBeVisible();

  // 保管すると、ふだんの表示から外れる。
  await published.getByRole("button", { name: "保管中に移す" }).click();
  await expect(
    main.getByText(
      "商品を保管中に移しました。お客さんには表示されません。「保管中」から、保管を解除できます。",
    ),
  ).toBeVisible();
  await expect(
    main.getByText("公開中と下書きの商品はありません。"),
  ).toBeVisible();

  // 保管中の表示には、保管中の商品だけが並ぶ。直す、販売の停止と再開、シェアはできず、保管の解除とコピーだけができる。
  await tabs.getByRole("link", { name: "保管中(2)" }).click();
  await expect(page).toHaveURL(/\/producer\/products\?view=archived$/);
  const items = main.getByRole("list", { name: "商品" }).getByRole("listitem");
  await expect(items).toHaveCount(2);
  const archived = productItem(page, "季節の 栗");
  await expect(archived.getByText("保管中", { exact: true })).toBeVisible();
  for (const name of [
    "販売を止める",
    "販売を再開する",
    "シェアする",
    "削除する",
  ]) {
    await expect(archived.getByRole("button", { name })).toHaveCount(0);
  }
  await expect(
    archived.getByRole("button", { name: "コピーする" }),
  ).toBeVisible();

  // 保管中の商品を開くと、直すフォームではなく、保管中であることを示す。
  await productItem(page, "去年の 柿").getByRole("link").click();
  const detail = visibleMain(page);
  await expect(
    detail.getByRole("heading", { level: 1, name: "保管中の商品" }),
  ).toBeVisible();
  await expect(detail.getByText("この商品は保管中です")).toBeVisible();
  await expect(detail.getByRole("textbox")).toHaveCount(0);
  await page.goBack();

  // 保管を解除すると、公開に戻るが、販売停止中のままである。
  await archived.getByRole("button", { name: "保管を解除する" }).click();
  await expect(
    main.getByText(
      "保管を解除しました。商品は販売停止中です。内容を確認してから、販売を再開してください。",
    ),
  ).toBeVisible();
  await expect(items).toHaveCount(1);
  await tabs.getByRole("link", { name: "公開中・下書き(1)" }).click();
  const restored = productItem(page, "季節の 栗");
  await expect(restored.getByText("販売停止中", { exact: true })).toBeVisible();
  await expect(
    restored.getByRole("button", { name: "販売を再開する" }),
  ).toBeVisible();
});
