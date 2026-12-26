import { expect, test } from "@playwright/test";

import {
  createProducer,
  removeProducerRole,
  setProducerLegalNotice,
  setProducerPage,
  setStripeAccountState,
} from "../support/producer-fixtures";
import { createProduct } from "../support/product-fixtures";
import { createTestSupabase } from "../support/supabase";

// 商品の一覧(SCR-008)、商品ページ(SCR-009)、森びとのページの商品(SCR-010)、トップページを、ログインしていない人が開けること
// (FR-031)を、本番と同じビルドで確かめる(TST-003。Issue #432)。森びとと商品は、データベースに直接作る(TST-023)。
// 行ごとの決まり(下書き、保管中の商品、役割が外れた森びとの商品を読めないこと)と、一覧の並びは、pgTAP のテスト
// (supabase/tests/database/products_public.test.sql)で確かめる。送料の額は、単体テスト(src/modules/product/shipping-fee.test.ts)で確かめる。
// 写真は、ファイルのない場所を入れる(写真そのものは、tests/e2e/producer-products.spec.ts で、画面から送って確かめる)。

test.use({ actionTimeout: 10_000 });

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3600_000);

// 注文を受け付けられる(Stripe の支払いの受け付けが有効な)、静岡県の森びとを作る。
async function createSellingProducer(displayName: string | null) {
  const producer = await createProducer(createTestSupabase());
  await setStripeAccountState(producer.producerId, {
    requirementsDue: false,
    requirementsDeadline: null,
    paymentsEnabled: true,
  });
  await setProducerLegalNotice(producer.producerId, {
    sellerName: "山田 太郎",
    postalCode: "4370215",
    prefectureCode: 22,
    addressLine: "周智郡森町森1-1",
    phone: "0538112222",
    shippingPrefectureCode: 22,
  });
  if (displayName) {
    await setProducerPage(producer.producerId, { displayName });
  }
  return producer;
}

test("ログインしていない人が、商品の一覧から商品ページを開き、価格、送料、引渡時期、表記へのリンクを見られる(FR-021、FR-031、FR-281、FR-287)", async ({
  page,
}) => {
  const producer = await createSellingProducer("一覧のテスト農園");
  // 一覧の最初のページに出るよう、公開した日時を先の時刻にする(ほかのテストの商品より前に並ぶ)。
  const productId = await createProduct(producer.producerId, {
    name: "地域別の送料のとうもろこし",
    status: "published",
    delivery: "regional",
    unitLabel: "箱",
    publishedAt: new Date(Date.now() + 3600_000),
  });

  await page.addInitScript(() => {
    delete (Navigator.prototype as { share?: unknown }).share;
  });
  await page.goto("/products");
  const list = page.getByRole("main");
  await expect(
    list.getByRole("heading", { level: 1, name: "すべての商品" }),
  ).toBeVisible();
  const card = list.getByRole("link", { name: /地域別の送料のとうもろこし/ });
  // 静岡県から60サイズで送るときの、いちばん安い額(最初の運賃表の、中部から関東などへの 940円)。
  await expect(card).toContainText("¥1,000");
  await expect(card).toContainText("送料 ¥940〜");
  await expect(card).toContainText("一覧のテスト農園");
  await card.click();

  await expect(page).toHaveURL(new RegExp(`/products/${productId}$`));
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { level: 1, name: "地域別の送料のとうもろこし" }),
  ).toBeVisible();
  await expect(main.getByText("販売中", { exact: true })).toBeVisible();
  // 価格は、名前の下と、数量と合計の枠の、2か所に出る。
  await expect(main.getByText("¥1,000", { exact: true }).first()).toBeVisible();
  await expect(main.getByText("税込/送料別")).toBeVisible();
  // 在庫が5以下のため、残りの数を示す(FR-034)。
  await expect(main.getByText("残り5箱 ご注文はお早めに")).toBeVisible();
  // お届け先を選ぶ前は、送料を額の幅で示し、合計の額は示さない(FR-287、FR-032)。
  const purchase = main.getByRole("region", { name: "数量と合計" });
  await expect(purchase).toContainText("¥940〜¥1,610");
  await expect(purchase).toContainText("お届け先を選ぶと表示されます");
  await expect(
    purchase.getByRole("link", { name: "送料について(運賃表)" }),
  ).toHaveAttribute("href", "/shipping-rates");
  const delivery = main.locator("dl").filter({ hasText: "発送の目安" });
  await expect(delivery).toContainText("注文から3日以内");
  await expect(delivery).toContainText(
    "お客様の都合による返品は、受け付けていません。",
  );
  await expect(main.getByText("テストの商品です。")).toBeVisible();
  // 発送元の都道府県(お届け先を選ぶ欄の選択肢にも「静岡県」があるため、「商品について」の表の中で確かめる)。
  await expect(
    main
      .locator("dl")
      .filter({ hasText: "発送元" })
      .getByText("静岡県", { exact: true }),
  ).toBeVisible();

  // SNS で共有したときの題名と画像を設定する(FR-310)。「シェアする」を示す(FR-308)。
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    "地域別の送料のとうもろこし",
  );
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    new RegExp(
      `^http.*/product-photos/${producer.producerId}/[0-9a-f-]{36}\\.jpg$`,
    ),
  );
  await main.getByRole("button", { name: "この商品をシェアする" }).click();
  await expect(main.getByRole("link", { name: "LINE で送る" })).toBeVisible();

  // 「森びとについて」に切り替えると、森びとのページへのリンクが出る。
  await main.getByRole("tab", { name: "森びとについて" }).click();
  const seller = main.getByRole("tabpanel", { name: "森びとについて" });
  await expect(
    seller.getByRole("link", { name: "特定商取引法に基づく表記" }),
  ).toHaveAttribute("href", `/producers/${producer.producerId}/legal-notice`);
  await seller.getByRole("link", { name: "森びとのページを見る" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/producers/${producer.producerId}$`),
  );
});

test("森びとのページに、その森びとの商品が、今買える商品を先にして並び、販売停止中と在庫切れが示される。下書きと保管中の商品は出ない(FR-034、FR-295、FR-299、FR-311、FR-325、FR-327)", async ({
  page,
}) => {
  const producer = await createSellingProducer("並びのテスト農園");
  const add = (
    name: string,
    options: Partial<Parameters<typeof createProduct>[1]> = {},
  ) =>
    createProduct(producer.producerId, {
      name,
      status: "published",
      ...options,
    });
  await add("買える商品(古い)", {
    publishedAt: hoursAgo(24),
    delivery: "flat",
  });
  const stopped = await add("販売を止めた商品", {
    salesStopped: true,
    salesStopNote: "次は6月ごろに販売します",
    publishedAt: hoursAgo(2),
  });
  await add("在庫が0の商品", { stock: 0, publishedAt: hoursAgo(3) });
  const draft = await add("下書きの商品", { status: "draft" });
  const archived = await add("保管中の商品", { status: "archived" });
  await add("買える商品(新しい)", {
    publishedAt: hoursAgo(1),
    delivery: "pickup",
    stock: 3,
  });

  await page.goto(`/producers/${producer.producerId}`);
  const products = page
    .getByRole("main")
    .getByRole("region", { name: "この森びとの商品" });
  const cards = products.getByRole("listitem");
  await expect(cards).toHaveCount(4);
  await expect(cards.nth(0)).toContainText("買える商品(新しい)");
  await expect(cards.nth(0)).toContainText("店で受け取り");
  await expect(cards.nth(0)).toContainText("残り 3個");
  await expect(cards.nth(1)).toContainText("買える商品(古い)");
  await expect(cards.nth(1)).toContainText("送料 ¥800");
  await expect(cards.nth(2)).toContainText("販売を止めた商品");
  await expect(cards.nth(2)).toContainText("販売停止中");
  await expect(cards.nth(3)).toContainText("在庫が0の商品");
  await expect(cards.nth(3)).toContainText("在庫切れ");

  // 販売停止中の商品ページは開ける。森びとの一言と、同じ森びとの今買える商品を示し、在庫の数は示さない(FR-034、FR-327)。
  await cards.nth(2).getByRole("link").click();
  await expect(page).toHaveURL(new RegExp(`/products/${stopped}$`));
  const main = page.getByRole("main");
  await expect(main.getByText("販売停止中", { exact: true })).toBeVisible();
  await expect(main.getByText("次は6月ごろに販売します")).toBeVisible();
  await expect(main.getByText(/在庫あり|ご注文はお早めに/)).toHaveCount(0);
  const more = main.getByRole("region", {
    name: "この森びとの、今買える商品",
  });
  await expect(more.getByRole("listitem")).toHaveCount(2);
  await expect(more).not.toContainText("在庫が0の商品");

  // 下書きと保管中の商品は、URL を知っていても開けない。
  for (const hidden of [draft, archived]) {
    await page.goto(`/products/${hidden}`);
    await expect(
      page.getByRole("heading", { name: "ページが見つかりません" }),
    ).toBeVisible();
  }
});

test("商品ページで、お届け先と数量を選ぶと、送料と合計が出る。選んだ都道府県は、次の商品ページでも選ばれている(FR-026、FR-032)", async ({
  page,
}) => {
  const producer = await createSellingProducer("合計のテスト農園");
  // 価格は 1,000円。在庫が2のため、選べる数量は2まで(数量の上限は5)。
  const regionalId = await createProduct(producer.producerId, {
    name: "合計を確かめる地域別の商品",
    status: "published",
    delivery: "regional",
    unitLabel: "箱",
    stock: 2,
  });
  const flatId = await createProduct(producer.producerId, {
    name: "合計を確かめる全国一律の商品",
    status: "published",
    delivery: "flat",
  });

  await page.goto(`/products/${regionalId}`);
  const main = page.getByRole("main");
  const purchase = main.getByRole("region", { name: "数量と合計" });
  const bar = main.getByRole("region", { name: "合計", exact: true });
  const prefecture = purchase.getByLabel("お届け先");
  await expect(prefecture).toHaveValue("");
  await expect(bar).toContainText("お届け先を選ぶと、合計が表示されます");

  // 静岡県から60サイズで送る額(最初の運賃表)。東京都は 940円、北海道は 1,610円。
  await prefecture.selectOption({ label: "東京都" });
  await expect(purchase).toContainText("送料(東京都)");
  await expect(purchase).toContainText("¥940");
  await expect(purchase.getByRole("definition").last()).toHaveText("¥1,940");
  await expect(bar).toContainText("¥1,940");
  await expect(bar).toContainText("合計(税込・送料込み)");

  // 数量を増やすと、商品の額だけが増え、送料は変わらない。数量の一覧は、在庫の数(2箱)までで、それを超える数は選べない。
  const quantity = purchase.getByLabel("数量");
  await expect(quantity).toHaveValue("1");
  await expect(quantity.getByRole("option")).toHaveText(["1箱", "2箱"]);
  await quantity.selectOption("2");
  await expect(purchase).toContainText("商品(¥1,000 × 2)");
  await expect(purchase.getByRole("definition").last()).toHaveText("¥2,940");
  await expect(bar).toContainText("¥2,940");
  await expect(main.getByText("残り2箱 ご注文はお早めに")).toBeVisible();

  await prefecture.selectOption({ label: "北海道" });
  await expect(purchase.getByRole("definition").last()).toHaveText("¥3,610");
  await quantity.selectOption("1");
  await expect(purchase.getByRole("definition").last()).toHaveText("¥2,610");

  // 開き直しても、選んだ都道府県が選ばれている。数量は1に戻る。
  await page.reload();
  await expect(prefecture).toHaveValue("1");
  await expect(purchase.getByRole("definition").last()).toHaveText("¥2,610");

  // 全国一律の商品は、お届け先を選ぶ欄がなく、最初から合計が出る(800円)。
  await page.goto(`/products/${flatId}`);
  await expect(
    main.getByRole("heading", {
      level: 1,
      name: "合計を確かめる全国一律の商品",
    }),
  ).toBeVisible();
  await expect(purchase.getByLabel("お届け先")).toHaveCount(0);
  await expect(purchase).toContainText("送料(全国一律)");
  await expect(purchase.getByRole("definition").last()).toHaveText("¥1,800");
  await expect(bar).toContainText("¥1,800");
});

test("数量の上限のない商品は、在庫の数まで選べ、まとめて買うと送料無料になる。上限のある商品は、上限まで選べる(FR-025、FR-026、FR-034、FR-346)", async ({
  page,
}) => {
  const producer = await createSellingProducer("まとめ買いのテスト農園");
  // 価格は 1,000円、全国一律の送料は 800円。在庫は8で、数量の上限はない。3袋以上で送料無料。
  const bulkId = await createProduct(producer.producerId, {
    name: "まとめて買うと送料無料の商品",
    status: "published",
    delivery: "flat",
    unitLabel: "袋",
    stock: 8,
    maxQuantity: null,
    freeShippingMinQuantity: 3,
  });
  // 在庫は5で、数量の上限は1。
  const limitedId = await createProduct(producer.producerId, {
    name: "数を限って売る商品",
    status: "published",
    delivery: "flat",
    maxQuantity: 1,
  });

  await page.goto(`/products/${bulkId}`);
  const main = page.getByRole("main");
  const purchase = main.getByRole("region", { name: "数量と合計" });
  const bar = main.getByRole("region", { name: "合計", exact: true });
  const quantity = purchase.getByLabel("数量");
  await expect(purchase).toContainText("3袋以上で送料無料。あと2袋です");
  await expect(purchase.getByRole("definition").last()).toHaveText("¥1,800");
  await quantity.selectOption("2");
  await expect(purchase).toContainText("3袋以上で送料無料。あと1袋です");
  await expect(purchase.getByRole("definition").last()).toHaveText("¥2,800");
  // 3袋から、送料が無料になり、合計に送料を足さない。
  await quantity.selectOption("3");
  await expect(purchase).toContainText("3袋以上のため、送料無料です");
  await expect(purchase.getByRole("definition").last()).toHaveText("¥3,000");
  await expect(bar).toContainText("¥3,000");
  // 在庫が6以上のため、在庫の数は示さず、「在庫あり」と示す(FR-034)。
  await expect(main.getByText("在庫あり")).toBeVisible();
  await expect(main.getByText(/残り/)).toHaveCount(0);
  // 買える数(8袋)が5より多いため、数量の一覧は、5袋までと「6+」である。
  await expect(quantity.getByRole("option")).toHaveText([
    "1袋",
    "2袋",
    "3袋",
    "4袋",
    "5袋",
    "6+",
  ]);
  // 「6+」を選ぶと、数を入れる欄に変わり、数量は6になる。
  await quantity.selectOption({ label: "6+" });
  const typed = purchase.getByRole("textbox", { name: "数量" });
  await expect(typed).toHaveValue("6");
  await expect(purchase.getByRole("definition").last()).toHaveText("¥6,000");
  await typed.fill("7");
  await expect(purchase.getByRole("definition").last()).toHaveText("¥7,000");
  // 在庫の数(8袋)より大きい数を入れると、8袋に収め、欄を離れると、欄の数も8に直す。
  await typed.fill("20");
  await expect(purchase.getByRole("definition").last()).toHaveText("¥8,000");
  await expect(bar).toContainText("¥8,000");
  await typed.blur();
  await expect(typed).toHaveValue("8");

  // 数量の上限のある商品は、数量の一覧が、上限(1個)までである。送料無料になる数の案内は出さない。
  await page.goto(`/products/${limitedId}`);
  await expect(
    main.getByRole("heading", { level: 1, name: "数を限って売る商品" }),
  ).toBeVisible();
  await expect(quantity.getByRole("option")).toHaveText(["1個"]);
  await expect(purchase.getByText(/送料無料/)).toHaveCount(0);
  await expect(purchase.getByRole("definition").last()).toHaveText("¥1,800");
});

test("店で受け取る商品の商品ページは、送料の代わりに、受け取る場所とキャンセル料を示す(FR-315、FR-318)", async ({
  page,
}) => {
  // 表示名のない森びと。商品ページには、特定商取引法に基づく表記の氏名(名称)を示す。
  const producer = await createSellingProducer(null);
  const productId = await createProduct(producer.producerId, {
    name: "店で受け取るおにぎり",
    status: "published",
    delivery: "pickup",
  });

  await page.goto(`/products/${productId}`);
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { level: 1, name: "店で受け取るおにぎり" }),
  ).toBeVisible();
  await expect(main.getByText("税込", { exact: true }).first()).toBeVisible();
  await expect(
    main.getByRole("heading", { name: "受け取りについて" }),
  ).toBeVisible();
  const pickup = main.locator("dl").filter({ hasText: "受け取る場所" });
  await expect(pickup).toContainText("森町森1-1 テストの店");
  await expect(pickup).toContainText("購入手続きで選びます。");
  await expect(pickup).toContainText("代金の20%がかかります。");
  await expect(main.getByText("発送の目安")).toHaveCount(0);
  await expect(main.getByText("発送元")).toHaveCount(0);
  // 店で受け取る商品は、お届け先と送料を示さず、数量と合計(税込)を示す(FR-032)。
  const purchase = main.getByRole("region", { name: "数量と合計" });
  await expect(purchase.getByLabel("お届け先")).toHaveCount(0);
  await expect(purchase.getByText("送料")).toHaveCount(0);
  await purchase.getByLabel("数量").selectOption("2");
  await expect(purchase.getByRole("definition").last()).toHaveText("¥2,000");
  await expect(
    main.getByRole("region", { name: "合計", exact: true }),
  ).toContainText("合計(税込)");
  await expect(main.getByRole("link", { name: /山田 太郎/ })).toHaveAttribute(
    "href",
    `/producers/${producer.producerId}`,
  );
});

test("在庫切れの商品ページには、数量と合計の枠と、合計の帯を出さない(FR-032、FR-034)", async ({
  page,
}) => {
  const producer = await createSellingProducer("在庫切れのテスト農園");
  const productId = await createProduct(producer.producerId, {
    name: "在庫が0の地域別の商品",
    status: "published",
    delivery: "regional",
    stock: 0,
  });

  await page.goto(`/products/${productId}`);
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { level: 1, name: "在庫が0の地域別の商品" }),
  ).toBeVisible();
  await expect(main.getByText("在庫切れ", { exact: true })).toBeVisible();
  // 買えない商品の合計を示さない。送料は、今までどおり、「お届けについて」に額の幅で示す(FR-287)。
  await expect(main.getByRole("region", { name: "数量と合計" })).toHaveCount(0);
  await expect(
    main.getByRole("region", { name: "合計", exact: true }),
  ).toHaveCount(0);
  await expect(
    main.locator("dl").filter({ hasText: "発送の目安" }),
  ).toContainText("¥940〜¥1,610");
});

test("注文を受け付けられない森びとの商品は、販売停止中と示し、森びとの一言を示さない。役割が外れた森びとの商品は開けない(FR-034、FR-163、FR-327)", async ({
  page,
}) => {
  // Stripe の支払いの受け付けが、まだ有効でない森びと。
  const producer = await createProducer(createTestSupabase());
  const productId = await createProduct(producer.producerId, {
    name: "受け付けが止まっている森びとの商品",
    status: "published",
    salesStopped: true,
    salesStopNote: "この一言は出さない",
  });

  await page.goto(`/products/${productId}`);
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", {
      level: 1,
      name: "受け付けが止まっている森びとの商品",
    }),
  ).toBeVisible();
  await expect(main.getByText("販売停止中", { exact: true })).toBeVisible();
  await expect(main.getByText("この一言は出さない")).toHaveCount(0);
  // 今買えない商品には、数量と合計の枠と、合計の帯を出さない(FR-032)。
  await expect(main.getByRole("region", { name: "数量と合計" })).toHaveCount(0);
  await expect(
    main.getByRole("region", { name: "合計", exact: true }),
  ).toHaveCount(0);

  await removeProducerRole(producer.producerId);
  await page.goto(`/products/${productId}`);
  await expect(
    page.getByRole("heading", { name: "ページが見つかりません" }),
  ).toBeVisible();
});
