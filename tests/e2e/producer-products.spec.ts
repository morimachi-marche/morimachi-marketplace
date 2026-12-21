import { expect, type Page, test } from "@playwright/test";

import { enrollFirstFactor, logInAsMember } from "../support/e2e-member";
import {
  createProducer,
  setProducerLegalNotice,
} from "../support/producer-fixtures";
import { createTestSupabase } from "../support/supabase";

// 商品の登録と更新の画面(SCR-038)で、商品を登録し、下書きに保存し、公開する流れと、公開に足りない項目の表示を、
// 本番と同じビルドで、画面から確かめる(基本設計書の TST-003。Issue #399)。
// 生産者は、データベースに直接作る(TST-023)。書き込みの関数が、ほかの生産者の商品を書かないことと、公開の条件は、
// pgTAP のテスト(supabase/tests/database/products.test.sql)で確かめる。

const password = "correct-horse-battery";

test.use({ actionTimeout: 10_000 });

// 文で探すときは、表示しているページの main の中だけを探す(Next.js は、前のページを隠したまま残すため)。
function visibleMain(page: Page) {
  return page.getByRole("main");
}

test("生産者は、商品を下書きに保存し、足りない項目を直して公開し、公開した商品を直せる(FR-020、FR-311、FR-312、FR-314、FR-320〜FR-322)", async ({
  page,
}) => {
  const producer = await createProducer(createTestSupabase(), { password });
  await logInAsMember(page, producer.email, password);
  await expect(page).toHaveURL(/\/second-factor(\?|$)/);
  await enrollFirstFactor(page, producer.email);

  // 森びとの画面のメニューの「商品」から、商品の一覧(SCR-037)を開き、「商品を登録する」で開ける。
  await page.goto("/producer");
  await page
    .getByRole("navigation", { name: "森びとの画面" })
    .getByRole("link", { name: "商品", exact: true })
    .click();
  await expect(page).toHaveURL(/\/producer\/products$/);
  await visibleMain(page).getByRole("link", { name: "商品を登録する" }).click();
  await expect(page).toHaveURL(/\/producer\/products\/new$/);
  const main = visibleMain(page);
  await expect(
    main.getByRole("heading", { level: 1, name: "商品を登録する" }),
  ).toBeVisible();

  // 説明の欄には、見出しのひな形が初めから入っている(FR-321)。
  await expect(main.getByRole("textbox", { name: "説明" })).toHaveValue(
    /^▼ どんな商品か\n\n▼ 量、大きさ\n\n▼ こだわり\n\n▼ 注文の前に知ってほしいこと/,
  );

  // 項目が空でも、下書きに保存できる(FR-311)。
  await main.getByRole("button", { name: "下書きに保存する" }).click();
  await expect(page).toHaveURL(
    /\/producer\/products\/[0-9a-f-]{36}\?result=draft_saved$/,
  );
  await expect(
    visibleMain(page).getByRole("heading", {
      level: 1,
      name: "下書きの商品を直す",
    }),
  ).toBeVisible();
  await expect(
    visibleMain(page).getByText(
      "下書きに保存しました。お客さんには、まだ見えません。",
    ),
  ).toBeVisible();

  const form = visibleMain(page);
  const publish = form.getByRole("button", { name: "この内容で公開する" });

  // 販売に必要な許可を確かめるチェックがないと、公開しない(FR-314)。
  await publish.click();
  await expect(
    form.getByText("下書きに保存しました。まだ公開していません。"),
  ).toBeVisible();
  await expect(
    form.getByText("公開するには、確かめてチェックを入れてください。"),
  ).toBeVisible();

  // 特定商取引法に基づく表記がないと、公開しない(FR-036)。直す画面へのリンクを示す。
  await form
    .getByRole("checkbox", {
      name: "この商品を作って売るために必要な許可や届け出は、すべて済ませていて、期限も切れていません",
    })
    .check();
  await publish.click();
  await expect(
    form.getByText(/特定商取引法に基づく表記を登録してください。/),
  ).toBeVisible();
  await expect(
    form.getByRole("alert").getByRole("link", { name: "森びとの情報" }),
  ).toBeVisible();

  // 商品の項目が足りないと、公開せず、足りない項目を、誤りの帯と欄の下に示す(FR-036)。
  await setProducerLegalNotice(producer.producerId, {
    sellerName: "テスト 農園",
    postalCode: "4370215",
    prefectureCode: 22,
    addressLine: "周智郡森町森1-1",
    phone: "0538111111",
    shippingPrefectureCode: 22,
  });
  await publish.click();
  await expect(
    form.getByText(
      "公開するには、入力していない項目が6つあります。赤い文字の欄を入れてください。",
    ),
  ).toBeVisible();
  // 商品の名前、価格、在庫の数
  await expect(form.getByText("公開するには、入力してください。")).toHaveCount(
    3,
  );
  // 消費税の税率、受け渡しの方法、お客さんの都合の返品
  await expect(form.getByText("公開するには、選んでください。")).toHaveCount(3);

  // 価格を入れると、その場で、手数料と受け取る額を示す(FR-320)。
  await form
    .getByRole("textbox", { name: "商品の名前" })
    .fill("朝どりの とうもろこし");
  await form.getByRole("textbox", { name: "価格(税込)" }).fill("1000");
  await form.getByRole("radio", { name: "8%" }).check();
  await form.getByRole("textbox", { name: "在庫の数" }).fill("10");
  await form.getByRole("radio", { name: "発送する" }).check();
  await form.getByRole("radio", { name: "全国一律" }).check();
  await form.getByRole("textbox", { name: "送料の額(税込)" }).fill("500");
  const payout = form.getByRole("region", { name: "あなたが受け取る額" });
  // 販売手数料は、決済手数料 (1000 + 500) × 3.96% = 59.4 と、アプリケーション手数料 1000 × 15% = 150 を足した額
  await expect(payout.getByText("− ¥209")).toBeVisible();
  await expect(payout.getByText("¥1,291")).toBeVisible();
  // 数え方を変えると、数の単位が変わる(FR-322)。
  await form.getByRole("textbox", { name: "数え方" }).fill("本");
  await expect(
    payout.getByText(/1本を売ったときの、およその額です。/),
  ).toBeVisible();
  await expect(
    payout.getByRole("link", { name: "利用規約(販売者向け)" }),
  ).toBeVisible();

  await form.getByRole("textbox", { name: "発送までの日数" }).fill("3");
  await form
    .getByRole("group", { name: "日時の指定" })
    .getByRole("radio", { name: "受けない" })
    .check();
  await form
    .getByRole("group", { name: "お客さんの都合の返品" })
    .getByRole("radio", { name: "受けない" })
    .check();
  await publish.click();

  // 公開した直後の画面に、「シェアする」と URL のコピーを示す(FR-309)。
  await expect(page).toHaveURL(
    /\/producer\/products\/[0-9a-f-]{36}\/published$/,
  );
  const published = visibleMain(page);
  await expect(
    published.getByRole("heading", { level: 1, name: "商品を公開しました" }),
  ).toBeVisible();
  await expect(
    published.getByRole("button", { name: "シェアする" }),
  ).toBeVisible();
  await expect(
    published.getByRole("button", { name: "URL をコピー" }),
  ).toBeVisible();
  await expect(published.getByText(/\/products\/[0-9a-f-]{36}$/)).toBeVisible();

  // 公開した商品は、受け渡しの方法を変えられず、必須の項目を空にして保存できない(FR-312)。
  await published.getByRole("link", { name: "この商品を直す" }).click();
  const edit = visibleMain(page);
  await expect(
    edit.getByRole("heading", { level: 1, name: "公開中の商品を直す" }),
  ).toBeVisible();
  await expect(
    edit.getByRole("radio", { name: "店で受け取る" }),
  ).toBeDisabled();
  await expect(edit.getByRole("textbox", { name: "商品の名前" })).toHaveValue(
    "朝どりの とうもろこし",
  );
  await expect(edit.getByRole("textbox", { name: "数え方" })).toHaveValue("本");
  await edit.getByRole("textbox", { name: "商品の名前" }).fill("");
  await edit.getByRole("button", { name: "変更を保存する" }).click();
  await expect(
    edit.getByText(
      "公開中の商品は、必須の項目を空にできません。入力していない項目が1つあります。",
    ),
  ).toBeVisible();

  // 必須の項目を入れれば、保存できる。
  await edit
    .getByRole("textbox", { name: "商品の名前" })
    .fill("朝どりの とうもろこし 3本");
  await edit.getByRole("button", { name: "変更を保存する" }).click();
  await expect(page).toHaveURL(/\?result=saved$/);
  await expect(
    visibleMain(page).getByRole("textbox", { name: "商品の名前" }),
  ).toHaveValue("朝どりの とうもろこし 3本");
});
