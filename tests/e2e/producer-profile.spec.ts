import { expect, type Page, test } from "@playwright/test";

import { addDays, formatDate, todayInJapan, weekdayOf } from "@/lib/japan-date";

import { createMember } from "../support/account-fixtures";
import {
  clickInProducerMenu,
  enrollFirstFactor,
  logInAsMember,
} from "../support/e2e-member";
import { createPhotoWithLocation } from "../support/photo";
import { createProducer, setProducerPage } from "../support/producer-fixtures";
import { createProduct } from "../support/product-fixtures";
import { createTestSupabase } from "../support/supabase";

// 生産者の情報の画面(SCR-039)で、特定商取引法に基づく表記(FR-012)、生産者のページの情報(FR-014、FR-289、FR-290、FR-292〜FR-294、FR-332)、発送元の都道府県(FR-028)、
// ヤマト運輸との掛売り契約の有無(FR-286)を登録し、更新する流れを、本番と同じビルドで、画面から確かめる(基本設計書の TST-003。
// Issue #326、Issue #342)。
// 生産者は、データベースに直接作る(TST-023)。書き込みの関数が、ほかの生産者の行を書かないことと、ログインの状態と役割を
// 確かめることは、pgTAP のテスト(supabase/tests/database/producer_profiles.test.sql)で確かめる。

const password = "correct-horse-battery";

test.use({ actionTimeout: 10_000 });

// 文で探すときは、表示しているページの main の中だけを探す。Next.js(Cache Components)は、画面の中で移ったときに、
// 前のページを隠したまま残すため、ページ全体から文で探すと、隠れた前のページの文も見つかる。
function visibleMain(page: Page) {
  return page.getByRole("main");
}

test("生産者は、生産者の情報の画面で、表記、発送元、掛売り契約の有無を登録し、更新できる(FR-012、FR-028、FR-286)", async ({
  page,
}) => {
  const producer = await createProducer(createTestSupabase(), { password });
  await logInAsMember(page, producer.email, password);
  await expect(page).toHaveURL(/\/second-factor(\?|$)/);
  await enrollFirstFactor(page, producer.email);

  // 森びとの画面のメニューの「基本設定」から開ける。
  await page.goto("/producer");
  await clickInProducerMenu(page, "基本設定");
  await page
    .getByRole("list", { name: "基本設定の項目" })
    .getByRole("link", { name: /森びとの情報/ })
    .click();
  await expect(page).toHaveURL(/\/producer\/profile$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "森びとの情報" }),
  ).toBeVisible();

  const legalNotice = page.getByRole("region", {
    name: "特定商取引法に基づく表記",
  });
  const saveLegalNotice = legalNotice.getByRole("button", {
    name: "表記を保存する",
  });

  // Stripe のアカウントがまだない生産者には、空の入力欄を示す(FR-282)。
  await expect(
    legalNotice.getByRole("textbox", { name: "氏名(名称)" }),
  ).toHaveValue("");
  await expect(legalNotice.getByRole("note")).toHaveCount(0);

  // 必要な項目が空のときは、保存しない(FR-012)。
  await saveLegalNotice.click();
  await expect(legalNotice.getByText("入力してください。")).toHaveCount(5);
  await expect(
    legalNotice.getByText("個人か法人かを選んでください。"),
  ).toBeVisible();

  // 帯の項目の名前を押すと、その欄に移る。値を入れると、送り直す前に、赤い文字も帯の名前も消える。
  const legalNoticeAlert = legalNotice.getByRole("alert");
  await expect(legalNoticeAlert.getByRole("link")).toHaveText([
    "個人か法人か",
    "氏名(名称)",
    "郵便番号",
    "都道府県",
    "市区町村と番地",
    "電話番号",
  ]);
  await legalNoticeAlert.getByRole("link", { name: "電話番号" }).click();
  const phone = legalNotice.getByRole("textbox", { name: "電話番号" });
  await expect(phone).toBeFocused();
  await phone.fill("03-1111-2222");
  await expect(legalNotice.getByText("入力してください。")).toHaveCount(4);
  await expect(
    legalNoticeAlert.getByRole("link", { name: "電話番号" }),
  ).toHaveCount(0);

  // 法人を選ぶと、代表者または責任者の氏名の欄が出て、空のままでは保存しない。住所は、分けて入れる。
  await legalNotice.getByRole("radio", { name: "法人" }).check();
  await legalNotice
    .getByRole("textbox", { name: "氏名(名称)" })
    .fill("株式会社 テスト農園");
  const postalCode = legalNotice.getByRole("textbox", { name: "郵便番号" });
  const prefecture = legalNotice.getByRole("combobox", { name: "都道府県" });
  await prefecture.selectOption({ label: "東京都" });
  await legalNotice
    .getByRole("textbox", { name: "市区町村と番地" })
    .fill("千代田区千代田1-1");
  await legalNotice
    .getByRole("textbox", { name: "電話番号" })
    .fill("03-1111-2222");

  // 郵便番号は、7桁の数字でないと保存しない。入れた値は、消さずに戻す。
  await postalCode.fill("100-001");
  await saveLegalNotice.click();
  await expect(
    legalNotice.getByText("郵便番号は、7桁の数字で入れてください。"),
  ).toBeVisible();
  await expect(legalNotice.getByText("入力してください。")).toHaveCount(1);
  await expect(postalCode).toHaveValue("100-001");
  // 選んだ「法人」と都道府県も、何も入れないうちから残っている。
  await expect(legalNotice.getByRole("radio", { name: "法人" })).toBeChecked();
  await expect(prefecture).toHaveValue("13");

  // 何も入れずに送り直しても、選んだ値が送られる(個人か法人か、都道府県の誤りにならない)。
  // 誤りの文は1回目から出ているため、送り直しの応答を待ってから確かめる。
  const resubmitted = page.waitForResponse(
    (response) => response.request().headers()["next-action"] !== undefined,
  );
  await saveLegalNotice.click();
  await resubmitted;
  await expect(
    legalNotice.getByText("郵便番号は、7桁の数字で入れてください。"),
  ).toBeVisible();
  await expect(
    legalNotice.getByText("個人か法人かを選んでください。"),
  ).toHaveCount(0);
  await expect(legalNotice.getByText("都道府県を選んでください。")).toHaveCount(
    0,
  );
  await expect(legalNotice.getByRole("radio", { name: "法人" })).toBeChecked();
  await expect(prefecture).toHaveValue("13");

  await legalNotice
    .getByRole("textbox", {
      name: "代表者または通信販売の業務の責任者の氏名",
    })
    .fill("山田 花子");
  await postalCode.fill("100-0001");
  await saveLegalNotice.click();
  await expect(page).toHaveURL(
    /\/producer\/profile\?result=legal_notice_saved$/,
  );
  // 保存の結果は、保存したフォームの中の、ボタンのすぐ上に示す。
  await expect(
    legalNotice.getByRole("status").filter({
      hasText: "特定商取引法に基づく表記を保存しました。",
    }),
  ).toBeInViewport({ ratio: 1 });
  // 保存した値が、入力欄に入っている。郵便番号と電話番号は、ハイフンを外した形で保存する。
  await expect(legalNotice.getByRole("radio", { name: "法人" })).toBeChecked();
  await expect(postalCode).toHaveValue("1000001");
  await expect(prefecture).toHaveValue("13");
  await expect(
    legalNotice.getByRole("textbox", { name: "電話番号" }),
  ).toHaveValue("0311112222");

  // 表記を更新できる。個人に変えると、代表者または責任者の氏名の欄は出なくなる。
  // 保存のあとの行き先は1回目と同じため、先に結果のないページを開き直し、保存のあとの行き先を待ってから、
  // 読み込み直して、データベースに保存された値を確かめる(フォームの状態ではなく)。
  await page.goto("/producer/profile");
  await legalNotice.getByRole("radio", { name: "個人" }).check();
  await expect(
    legalNotice.getByRole("textbox", {
      name: "代表者または通信販売の業務の責任者の氏名",
    }),
  ).toHaveCount(0);
  await legalNotice
    .getByRole("textbox", { name: "氏名(名称)" })
    .fill("山田 太郎");
  await legalNotice
    .getByRole("textbox", { name: "建物名、部屋番号など(なければ空のまま)" })
    .fill("テストビル 2階");
  await saveLegalNotice.click();
  await expect(page).toHaveURL(
    /\/producer\/profile\?result=legal_notice_saved$/,
  );
  await page.reload();
  await expect(legalNotice.getByRole("radio", { name: "個人" })).toBeChecked();
  await expect(
    legalNotice.getByRole("textbox", {
      name: "代表者または通信販売の業務の責任者の氏名",
    }),
  ).toHaveCount(0);
  await expect(
    legalNotice.getByRole("textbox", { name: "氏名(名称)" }),
  ).toHaveValue("山田 太郎");
  await expect(
    legalNotice.getByRole("textbox", {
      name: "建物名、部屋番号など(なければ空のまま)",
    }),
  ).toHaveValue("テストビル 2階");

  // 発送元の都道府県(FR-028)。選ばないと保存しない。
  const shippingOrigin = page.getByRole("region", { name: "発送元" });
  const originPrefecture = shippingOrigin.getByRole("combobox", {
    name: "発送元の都道府県",
  });
  await shippingOrigin
    .getByRole("button", { name: "発送元を保存する" })
    .click();
  await expect(shippingOrigin.getByText("入力してください。")).toBeVisible();
  await originPrefecture.selectOption({ label: "北海道" });
  await shippingOrigin
    .getByRole("button", { name: "発送元を保存する" })
    .click();
  await expect(page).toHaveURL(/\?result=shipping_origin_saved$/);
  // ほかのフォームの結果は残さない。
  await expect(
    visibleMain(page).getByText("特定商取引法に基づく表記を保存しました。"),
  ).toHaveCount(0);
  await expect(originPrefecture).toHaveValue("1");

  // 掛売り契約の有無(FR-286)。答えていないときは、どちらも選ばれていない。選ばないと保存しない。
  const creditContract = page.getByRole("region", {
    name: "ヤマト運輸との掛売り契約",
  });
  const hasContract = creditContract.getByRole("radio", { name: "結んでいる" });
  const noContract = creditContract.getByRole("radio", {
    name: "結んでいない",
  });
  await expect(hasContract).not.toBeChecked();
  await expect(noContract).not.toBeChecked();
  const saveContract = creditContract.getByRole("button", {
    name: "掛売り契約の有無を保存する",
  });
  await saveContract.click();
  await expect(
    creditContract.getByText("どちらかを選んでください。"),
  ).toBeVisible();
  await noContract.check();
  await saveContract.click();
  await expect(page).toHaveURL(/\?result=yamato_credit_contract_saved$/);
  await expect(
    creditContract.getByText("ヤマト運輸との掛売り契約の有無を保存しました。"),
  ).toBeInViewport({ ratio: 1 });
  await expect(noContract).toBeChecked();
  // 変えられる。表記と同じく、結果のないページを開き直してから保存し、読み込み直して、保存された値を確かめる。
  await page.goto("/producer/profile");
  await hasContract.check();
  await saveContract.click();
  await expect(page).toHaveURL(/\?result=yamato_credit_contract_saved$/);
  await page.reload();
  await expect(hasContract).toBeChecked();
  await expect(noContract).not.toBeChecked();

  // 購入者が見るページ(生産者のページ、表記のページ)には、掛売り契約の有無を示さない(議事録_2026_1211)。
  // ページが表示されたことを、表示名と氏名で確かめてから、示していないことを確かめる。
  await setProducerPage(producer.producerId, { displayName: "見本農園" });
  for (const [path, shown] of [
    [`/producers/${producer.producerId}`, "見本農園"],
    [`/producers/${producer.producerId}/legal-notice`, "山田 太郎"],
  ]) {
    await page.goto(path);
    await expect(visibleMain(page).getByText(shown).first()).toBeVisible();
    await expect(visibleMain(page).getByText(/掛売り/)).toHaveCount(0);
  }
});

test("生産者は、プロフィールと、店の情報と SNS を登録し、プレビューで確かめてから、ページを公開し、準備中に戻せる(FR-014、FR-289、FR-290、FR-292〜FR-295、FR-310、FR-332、FR-334〜FR-336)", async ({
  page,
}) => {
  const producer = await createProducer(createTestSupabase(), { password });
  await logInAsMember(page, producer.email, password);
  await expect(page).toHaveURL(/\/second-factor(\?|$)/);
  await enrollFirstFactor(page, producer.email);
  await page.goto("/producer/profile");

  // 何も入れていない間は、準備中と示し、足りない項目を並べる。「ページを公開する」は押せない(FR-334)。
  const section = page.getByRole("region", { name: "森びとのページ" });
  await expect(section.getByText("準備中", { exact: true })).toBeVisible();
  const publish = section.getByRole("button", { name: "ページを公開する" });
  await expect(publish).toBeDisabled();
  const content = page.getByRole("region", {
    name: "プロフィール",
    exact: true,
  });
  const save = content.getByRole("button", {
    name: "プロフィールを保存する",
  });
  const ownPage = section.getByRole("link", { name: "自分のページを見る" });
  await expect(ownPage).toHaveCount(0);
  // 準備中の間は、ページを知らせる「シェアする」と「URL をコピー」を示さない(FR-309)。
  const share = section.getByRole("region", {
    name: "あなたのページを、Instagram や LINE で知らせましょう",
  });
  await expect(share).toHaveCount(0);
  await expect(section.getByRole("listitem")).toHaveText([
    "表示名",
    "売っているもの",
    "カバー画像",
    "プロフィール画像",
    "紹介文",
  ]);

  // 写真でないファイルは加えず、理由を示す。
  const cover = content.getByLabel("カバー画像", { exact: true });
  await cover.setInputFiles({
    name: "memo.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("memo"),
  });
  await expect(
    content.getByText("「memo.txt」は、写真として読み込めません。", {
      exact: false,
    }),
  ).toBeVisible();

  // 画像だけがない状態で保存すると、足りない項目が、カバー画像とプロフィール画像だけになる。
  await content.getByRole("textbox", { name: "表示名" }).fill("見本農園");
  await content.getByRole("textbox", { name: "売っているもの" }).fill("野菜");
  await content
    .getByRole("textbox", { name: "紹介文" })
    .fill("野菜を育てています。\n漬物も出します。");
  await save.click();
  await expect(page).toHaveURL(/\?result=page_saved$/);
  await expect(
    content
      .getByRole("status")
      .filter({ hasText: "プロフィールを保存しました。" }),
  ).toBeInViewport({ ratio: 1 });
  await expect(section.getByText("準備中", { exact: true })).toBeVisible();
  await expect(section.getByRole("link", { name: "カバー画像" })).toBeVisible();
  await expect(
    section.getByRole("link", { name: "プロフィール画像" }),
  ).toBeVisible();
  await expect(section.getByRole("link", { name: "表示名" })).toHaveCount(0);

  // カバー画像を選ぶと、その場で送り、枠に示す。カバー画像だけを保存しても、プロフィール画像がないため、準備中のままである(FR-294)。
  const photo = await createPhotoWithLocation(page, {
    width: 800,
    height: 600,
    color: "#3f7a1d",
  });
  await cover.setInputFiles({
    name: "cover.jpg",
    mimeType: "image/jpeg",
    buffer: photo,
  });
  await expect(
    content.getByRole("img", { name: "登録するカバー画像" }),
  ).toBeVisible();
  await expect(
    content.getByText("写真として読み込めません。", { exact: false }),
  ).toHaveCount(0);
  await save.click();
  await expect(section.getByRole("link", { name: "カバー画像" })).toHaveCount(
    0,
  );
  await expect(section.getByText("準備中", { exact: true })).toBeVisible();
  await expect(
    section.getByRole("link", { name: "プロフィール画像" }),
  ).toBeVisible();

  // プロフィール画像も選んで保存すると、足りない項目がなくなり、「ページを公開する」を押せるようになる。保存しただけでは、公開されない(FR-334)。
  await content.getByLabel("プロフィール画像", { exact: true }).setInputFiles({
    name: "profile.jpg",
    mimeType: "image/jpeg",
    buffer: photo,
  });
  await expect(
    content.getByRole("img", { name: "登録するプロフィール画像" }),
  ).toBeVisible();
  // 保存の行き先は1回目と同じため、公開のボタンが押せるようになったことで、保存が終わったことを確かめる。
  await save.click();
  await expect(publish).toBeEnabled();
  await expect(section.getByText("準備中", { exact: true })).toBeVisible();
  await expect(ownPage).toHaveCount(0);

  // プレビューで、公開の前に、お客さんと同じ表示を確かめられる(FR-336)。お客さんのページは、まだ準備中である。
  await section.getByRole("link", { name: "プレビューを見る" }).click();
  await expect(page).toHaveURL(/\/producer\/profile\/preview$/);
  await expect(
    page.getByText("このページは、まだ公開されていません。", { exact: false }),
  ).toBeVisible();
  await expect(
    visibleMain(page).getByRole("heading", { level: 1, name: "見本農園" }),
  ).toBeVisible();
  await expect(
    visibleMain(page).getByText("野菜を育てています。", { exact: false }),
  ).toBeVisible();
  await page.goto(`/producers/${producer.producerId}`);
  await expect(
    visibleMain(page).getByText("この森びとのページは、準備中です。"),
  ).toBeVisible();

  // 「ページを公開する」を押すと、公開される。
  await page.goto("/producer/profile");
  await publish.click();
  await expect(page).toHaveURL(/\?result=page_published$/);
  await expect(section.getByText("公開中", { exact: true })).toBeVisible();
  await expect(
    section.getByText("ページを公開しました。", { exact: false }),
  ).toBeVisible();
  await expect(ownPage).toHaveAttribute(
    "href",
    `/producers/${producer.producerId}`,
  );
  // 公開中は、ページを知らせる「シェアする」と「URL をコピー」を、ここに示す(FR-309)。
  await expect(share.getByRole("button", { name: "シェアする" })).toBeVisible();
  await expect(
    share.getByRole("button", { name: "URL をコピー" }),
  ).toBeVisible();
  await expect(content.getByRole("textbox", { name: "紹介文" })).toHaveValue(
    "野菜を育てています。\n漬物も出します。",
  );

  // 店の情報と SNS。直せないリンクは保存せず、欄の下に直し方を示す(FR-293)。
  const shop = page.getByRole("region", { name: "店の情報と SNS" });
  const saveShop = shop.getByRole("button", {
    name: "店の情報と SNS を保存する",
  });
  const website = shop.getByRole("textbox", { name: "ウェブサイト" });
  await shop.getByRole("textbox", { name: "営業時間" }).fill("10:00〜17:00");
  await shop.getByRole("textbox", { name: "Instagram" }).fill("@mihon_farm");
  await website.fill("http://example.com/");
  await saveShop.click();
  await expect(
    shop.getByText("https:// で始まる URL を入れてください。"),
  ).toBeVisible();
  await website.fill("https://example.com/farm");
  await saveShop.click();
  await expect(page).toHaveURL(/\?result=shop_saved$/);
  await expect(shop.getByRole("textbox", { name: "Instagram" })).toHaveValue(
    "https://www.instagram.com/mihon_farm/",
  );

  // 購入者が見るページに、登録した項目が出る。画像は、Next.js の画像の変換を通して出す(OPS-002)。
  await page.goto(`/producers/${producer.producerId}`);
  const main = visibleMain(page);
  await expect(
    main.getByRole("heading", { level: 1, name: "見本農園" }),
  ).toBeVisible();
  for (const name of ["見本農園のカバー画像", "見本農園のプロフィール画像"]) {
    await expect
      .poll(() =>
        main
          .getByRole("img", { name })
          .evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBeGreaterThan(0);
  }
  await expect(main.getByText("10:00〜17:00")).toBeVisible();
  await expect(
    main.getByRole("link", { name: "ウェブサイト" }),
  ).toHaveAttribute("href", "https://example.com/farm");

  // プロフィール画像は、差し替えだけができる(削除の操作はない。FR-290)。公開中は、公開の項目を空にして保存できず、理由を示す(FR-294)。
  await page.goto("/producer/profile");
  await expect(
    content.getByRole("button", { name: "プロフィール画像を削除する" }),
  ).toHaveCount(0);
  await content.getByRole("textbox", { name: "紹介文" }).fill("");
  await save.click();
  await expect(
    content.getByText("公開中のページでは、空にできません。", {
      exact: false,
    }),
  ).toBeVisible();
  await page.goto(`/producers/${producer.producerId}`);
  await expect(
    visibleMain(page).getByText("野菜を育てています。", { exact: false }),
  ).toBeVisible();

  // 「準備中にする」を押すと、起きることを示す。もう一度押すと、準備中に戻る。内容は消えない(FR-335)。
  await page.goto("/producer/profile");
  await section.getByRole("button", { name: "準備中にする" }).click();
  const confirm = section.getByRole("group", {
    name: "ページを準備中にする確認",
  });
  await expect(confirm.getByRole("listitem")).toHaveText([
    "お客さんには「準備中」と表示されます。",
    "森びとの一覧と検索に出なくなります。",
    "商品は、そのまま販売されます。",
  ]);
  await confirm.getByRole("button", { name: "準備中にする" }).click();
  await expect(page).toHaveURL(/\?result=page_unpublished$/);
  await expect(section.getByText("準備中", { exact: true })).toBeVisible();
  await expect(content.getByRole("textbox", { name: "紹介文" })).toHaveValue(
    "野菜を育てています。\n漬物も出します。",
  );
  await expect(
    content.getByRole("img", { name: "登録するカバー画像" }),
  ).toBeVisible();
  await expect(
    content.getByRole("img", { name: "登録するプロフィール画像" }),
  ).toBeVisible();
  await page.goto(`/producers/${producer.producerId}`);
  await expect(
    visibleMain(page).getByText("この森びとのページは、準備中です。"),
  ).toBeVisible();

  // 準備中に戻したページは、もう一度公開できる。
  await page.goto("/producer/profile");
  await publish.click();
  await expect(section.getByText("公開中", { exact: true })).toBeVisible();
  await page.goto(`/producers/${producer.producerId}`);
  await expect(
    visibleMain(page).getByRole("heading", { level: 1, name: "見本農園" }),
  ).toBeVisible();
});

test("生産者は、定休日を曜日のボタンで、臨時の休みをカレンダーで選んで保存でき、自分のページと、店で受け取る商品の商品ページに出る(FR-367、FR-368)", async ({
  page,
}) => {
  const producer = await createProducer(createTestSupabase(), { password });
  await setProducerPage(producer.producerId, { displayName: "見本の和菓子店" });
  const [pickup, shipping] = await Promise.all([
    createProduct(producer.producerId, {
      name: "店で受け取る栗きんとん",
      status: "published",
      delivery: "pickup",
    }),
    createProduct(producer.producerId, {
      name: "発送する栗きんとん",
      status: "published",
    }),
  ]);
  await logInAsMember(page, producer.email, password);
  await expect(page).toHaveURL(/\/second-factor(\?|$)/);
  await enrollFirstFactor(page, producer.email);

  await page.goto("/producer/profile");
  const closures = page.getByRole("region", { name: "店の休み" });
  const calendar = closures.getByRole("group", {
    name: "臨時の休みを選ぶカレンダー",
  });
  const save = closures.getByRole("button", { name: "店の休みを保存する" });
  await expect(calendar.getByRole("button", { name: "前の月" })).toBeDisabled();

  // 来月の、最初の土曜日と、その2日あとの月曜日を、臨時の休みにする。間の日曜日は、定休日にする。
  const today = todayInJapan();
  const nextMonth = addDays(`${today.slice(0, 7)}-01`, 31).slice(0, 7);
  let saturday = `${nextMonth}-01`;
  while (weekdayOf(saturday) !== 6) {
    saturday = addDays(saturday, 1);
  }
  const label = (date: string) => formatDate(date, today);
  const sunday = addDays(saturday, 1);
  const monday = addDays(saturday, 2);
  await calendar.getByRole("button", { name: "次の月" }).click();
  const day = (date: string) =>
    calendar.getByRole("button", { name: label(date) });

  // 曜日のボタンを押すと、カレンダーのその曜日が定休日になり、押せなくなる。
  await expect(day(sunday)).toBeEnabled();
  await closures.getByRole("button", { name: "日曜日", exact: true }).click();
  await expect(day(sunday)).toBeDisabled();
  await expect(day(sunday)).toHaveText(/定休$/);

  // 日を押すと臨時の休みになり、もう一度押すと取り消せる。
  await day(saturday).click();
  await day(monday).click();
  const friday = addDays(saturday, 6);
  await day(friday).click();
  await expect(day(friday)).toHaveAttribute("aria-pressed", "true");
  await day(friday).click();
  await expect(day(friday)).toHaveAttribute("aria-pressed", "false");
  const period = `${label(saturday)}〜${label(monday)}`;
  await expect(closures.getByRole("listitem")).toHaveText([period]);
  await expect(
    closures.getByText("変更は、まだ保存されていません。"),
  ).toBeVisible();

  await save.click();
  await expect(page).toHaveURL(/\?result=shop_closures_saved$/);
  await expect(closures.getByText("店の休みを保存しました。")).toBeVisible();
  await expect(
    closures.getByText("変更は、まだ保存されていません。"),
  ).toHaveCount(0);
  await expect(
    closures.getByRole("button", { name: "日曜日", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(closures.getByRole("listitem")).toHaveText([period]);

  // 自分のページと、店で受け取る商品の商品ページに出る。発送する商品の商品ページには出ない。
  await page.goto(`/producers/${producer.producerId}`);
  const shop = visibleMain(page).getByRole("region", {
    name: "店舗・施設の情報",
  });
  await expect(shop.getByRole("term")).toHaveText(["定休日", "臨時の休み"]);
  await expect(shop.getByRole("definition")).toHaveText(["日曜日", period]);
  await page.goto(`/products/${pickup}`);
  const receiving = visibleMain(page)
    .locator("dl")
    .filter({ hasText: "受け取る場所" });
  await expect(receiving).toContainText("日曜日");
  await expect(receiving).toContainText(period);
  await page.goto(`/products/${shipping}`);
  await expect(
    visibleMain(page).getByRole("heading", { name: "お届けについて" }),
  ).toBeVisible();
  await expect(visibleMain(page).getByText("定休日")).toHaveCount(0);
  await expect(visibleMain(page).getByText("臨時の休み")).toHaveCount(0);

  // どちらも外して保存すると、ページから消える。
  await page.goto("/producer/profile");
  await closures.getByRole("button", { name: "日曜日", exact: true }).click();
  await calendar.getByRole("button", { name: "次の月" }).click();
  await day(saturday).click();
  await day(monday).click();
  await save.click();
  await expect(page).toHaveURL(/\?result=shop_closures_saved$/);
  await page.goto(`/producers/${producer.producerId}`);
  await expect(
    visibleMain(page).getByRole("heading", { level: 1 }),
  ).toBeVisible();
  await expect(shop).toHaveCount(0);
});

test("ログインしていない人は、生産者の情報の画面を開くとログインのページに移り、生産者の役割がない会員は、ログインしても開けない(AUTH-007、AUTH-030)", async ({
  page,
}) => {
  const member = await createMember(createTestSupabase(), { password });

  await page.goto("/producer/profile");
  await expect(page).toHaveURL(/\/login\?next=%2Fproducer%2Fprofile$/);

  // ログインのあと、開こうとした画面に戻るが、役割がないため、ページがないことを示す。
  await logInAsMember(page, member.email, password, { stayOnPage: true });
  await expect(page).toHaveURL(/\/producer\/profile$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "ページが見つかりません" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "森びとの情報" })).toHaveCount(
    0,
  );
});
