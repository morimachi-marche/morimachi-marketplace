import { expect, test } from "@playwright/test";

import {
  addProducerPageArticles,
  createProducer,
  removeProducerRole,
  setProducerLegalNotice,
  setProducerPage,
} from "../support/producer-fixtures";
import { createTestSupabase } from "../support/supabase";

// 生産者のページ(SCR-010)と、特定商取引法に基づく表記のページ(SCR-011)を、ログインしていない人が開けること
// (FR-210、FR-013)を、本番と同じビルドで確かめる(TST-003。Issue #332)。生産者と公開の情報は、データベースに直接作る(TST-023)。
// 行ごとの決まり(役割が外れた生産者の行を読めないこと)は、pgTAP のテスト(supabase/tests/database/producer_profiles.test.sql、producer_pages.test.sql)で確かめる。

test.use({ actionTimeout: 10_000 });

test("ログインしていない人が、生産者のページと表記のページを開き、生産者が登録した情報とサイトで共通の項目を見られる(FR-013、FR-210)", async ({
  page,
}) => {
  const producer = await createProducer(createTestSupabase());
  await setProducerPage(producer.producerId, {
    displayName: "テスト農園",
    introduction: "山の上で育てています。\n毎朝、収穫しています。",
    offerings: "朝どりの野菜",
    shopAddress: "森町1-1",
    instagramUrl: "https://www.instagram.com/test_farm/",
  });
  await setProducerLegalNotice(producer.producerId, {
    sellerName: "山田 太郎",
    postalCode: "9000001",
    prefectureCode: 47,
    addressLine: "那覇市1-1",
    phone: "0981112222",
    shippingPrefectureCode: 47,
  });

  // 共有の機能(Web Share API)があるかは、ブラウザーと OS で変わるため、ないブラウザーとして確かめる。
  await page.addInitScript(() => {
    delete (Navigator.prototype as { share?: unknown }).share;
  });
  await page.goto(`/producers/${producer.producerId}`);
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { level: 1, name: "テスト農園" }),
  ).toBeVisible();
  await expect(main.getByText("毎朝、収穫しています。")).toBeVisible();
  await expect(main.getByText("朝どりの野菜")).toBeVisible();

  // 登録した店の情報とリンクだけを示し、登録していない項目は、名前も示さない(FR-292、FR-295)。
  const shop = main.getByRole("region", { name: "店舗・施設の情報" });
  await expect(shop.getByText("森町1-1")).toBeVisible();
  await expect(shop.getByText("営業時間")).toHaveCount(0);
  await expect(shop.getByRole("link")).toHaveText(["Instagram"]);
  await expect(shop.getByRole("link", { name: "Instagram" })).toHaveAttribute(
    "href",
    "https://www.instagram.com/test_farm/",
  );

  // SNS で共有したときの題名とページの URL を設定する(FR-310)。
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    "テスト農園",
  );
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
    "content",
    new RegExp(`/producers/${producer.producerId}$`),
  );
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    new RegExp(
      `^http.*/producer-photos/${producer.producerId}/[0-9a-f-]{36}\\.jpg$`,
    ),
  );
  // 「シェアする」で、共有の機能が使えないブラウザーでは、X、Facebook、LINE のリンクと URL のコピーを示す(FR-308)。
  await main.getByRole("button", { name: "シェアする" }).click();
  for (const name of ["X でポスト", "Facebook でシェア", "LINE で送る"]) {
    await expect(main.getByRole("link", { name })).toBeVisible();
  }
  await expect(
    main.getByRole("button", { name: "URL をコピー" }),
  ).toBeVisible();

  await main.getByRole("link", { name: "特定商取引法に基づく表記" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/producers/${producer.producerId}/legal-notice$`),
  );
  const notice = page.getByRole("main");
  await expect(
    notice.getByRole("heading", { level: 1, name: "特定商取引法に基づく表記" }),
  ).toBeVisible();
  const seller = notice.getByRole("region", { name: "販売事業者" });
  await expect(seller.getByText("山田 太郎")).toBeVisible();
  await expect(seller.getByText("〒900-0001 沖縄県那覇市1-1")).toBeVisible();
  await expect(seller.getByText("0981112222")).toBeVisible();
  // 個人の表記には、代表者の項目を出さない。
  await expect(
    seller.getByText("代表者または通信販売の業務の責任者"),
  ).toHaveCount(0);
  const terms = notice.getByRole("region", { name: "販売の条件" });
  for (const label of [
    "販売価格",
    "送料",
    "支払いの方法",
    "支払いの時期",
    "引渡時期",
    "返品と取り消し",
  ]) {
    await expect(terms.getByText(label, { exact: true })).toBeVisible();
  }
  // 返品の条件は、このページに書く(商品ページには、返品を受けるかどうかだけを示す。FR-013)。
  const returns = terms.getByText(/お客様の都合による返品を受け付けるかは/);
  await expect(returns).toContainText("発送のお知らせの翌日から14日目です。");
  await expect(returns).toContainText(
    "送料(送料が無料のご注文では返品の手数料)と販売手数料を引いた額です。",
  );
  await expect(returns).toContainText(
    "返品の手数料の額は、商品ごとに決まり、購入手続きの最後の画面に示します。",
  );
  await expect(returns).toContainText(
    "発送の前の取り消しは、注文の画面のメッセージで、販売者にご連絡ください。",
  );

  // 生産者のページに戻れる。
  await notice.getByRole("link", { name: "テスト農園に戻る" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/producers/${producer.producerId}$`),
  );

  // 表記のページの「送料」から、運賃表のページを開ける(FR-030、SCR-012)。
  await page.goBack();
  await expect(page).toHaveURL(
    new RegExp(`/producers/${producer.producerId}/legal-notice$`),
  );
  await terms.getByRole("link", { name: "運賃表" }).click();
  await expect(page).toHaveURL(/\/shipping-rates$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "運賃表" }),
  ).toBeVisible();
});

test("何も入れていない生産者のページは、準備中と示し、表記のページは、まだ登録していないと示す", async ({
  page,
}) => {
  const producer = await createProducer(createTestSupabase());

  await page.goto(`/producers/${producer.producerId}`);
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { level: 1, name: "準備中の森びと" }),
  ).toBeVisible();
  await expect(
    main.getByText("この森びとのページは、準備中です。"),
  ).toBeVisible();
  // 準備中のページには、「シェアする」を置かない。
  await expect(main.getByRole("button", { name: "シェアする" })).toHaveCount(0);

  await page.goto(`/producers/${producer.producerId}/legal-notice`);
  await expect(
    page
      .getByRole("region", { name: "販売事業者" })
      .getByText("この販売者は、まだ表記を登録していません。", {
        exact: false,
      }),
  ).toBeVisible();
});

for (const [name, missing] of [
  ["表示名", { displayName: null }],
  ["紹介文", { displayName: "準備中農園", introduction: null }],
  ["売っているもの", { displayName: "準備中農園", offerings: null }],
  ["カバー画像", { displayName: "準備中農園", hasCoverPhoto: false }],
  ["プロフィール画像", { displayName: "準備中農園", hasProfilePhoto: false }],
] as const) {
  test(`${name}がない生産者のページは、準備中であることと、表記へのリンクだけを示す(FR-294)`, async ({
    page,
  }) => {
    const producer = await createProducer(createTestSupabase());
    await setProducerPage(producer.producerId, {
      shopAddress: "森町1-1",
      ...missing,
    });
    await page.goto(`/producers/${producer.producerId}`);
    const main = page.getByRole("main");
    await expect(main).toHaveText(
      "準備中の森びとこの森びとのページは、準備中です。特定商取引法に基づく表記",
    );
    // 共有したときの題名と画像も、準備中の間は付けない。
    await expect(page.locator('meta[property="og:image"]')).toHaveCount(0);
    await expect(page).not.toHaveTitle(/準備中農園/);
  });
}

test("5つの項目がそろっていても、生産者が公開していないページは、準備中であることと、表記へのリンクだけを示す(FR-294、FR-334)", async ({
  page,
}) => {
  const producer = await createProducer(createTestSupabase());
  await setProducerPage(producer.producerId, {
    displayName: "準備中農園",
    shopAddress: "森町1-1",
    published: false,
  });
  await page.goto(`/producers/${producer.producerId}`);
  await expect(page.getByRole("main")).toHaveText(
    "準備中の森びとこの森びとのページは、準備中です。特定商取引法に基づく表記",
  );
  await expect(page.locator('meta[property="og:image"]')).toHaveCount(0);
  await expect(page).not.toHaveTitle(/準備中農園/);
});

test("公開していたページも、生産者の役割が外れると、見つからないと示す(FR-163、FR-294、NFR-024)", async ({
  page,
}) => {
  const producer = await createProducer(createTestSupabase());
  await setProducerPage(producer.producerId, { displayName: "外れる農園" });
  await addProducerPageArticles(producer.producerId, [
    { heading: "外れる農園のこだわり", body: "本文です。" },
  ]);
  await page.goto(`/producers/${producer.producerId}`);
  await expect(
    page.getByRole("heading", { level: 1, name: "外れる農園" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "外れる農園のこだわり" }),
  ).toBeVisible();

  await removeProducerRole(producer.producerId);

  await page.goto(`/producers/${producer.producerId}`);
  await expect(
    page.getByRole("heading", { name: "ページが見つかりません" }),
  ).toBeVisible();
  await expect(page.getByText("外れる農園")).toHaveCount(0);
});

test("役割が外れた生産者と、記録にない生産者のページは、見つからないと示す(FR-163)", async ({
  page,
}) => {
  const removed = await createProducer(createTestSupabase(), { removed: true });
  for (const path of [
    `/producers/${removed.producerId}`,
    `/producers/${removed.producerId}/legal-notice`,
    "/producers/00000000-0000-4000-8000-000000000000",
    "/producers/not-a-producer/legal-notice",
  ]) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: "ページが見つかりません" }),
    ).toBeVisible();
  }
});
