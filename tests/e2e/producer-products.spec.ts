import { expect, type Locator, type Page, test } from "@playwright/test";

import { PRODUCT_PHOTO_BUCKET } from "@/modules/product/photo-limits";

import { enrollFirstFactor, logInAsMember } from "../support/e2e-member";
import {
  dropWithKeyboard,
  expectSortAnnouncement,
  liftAndMoveWithKeyboard,
} from "../support/e2e-sortable";
import { createPhotoWithLocation, readJpegSize } from "../support/photo";
import {
  createProducer,
  setProducerLegalNotice,
} from "../support/producer-fixtures";
import { createProduct } from "../support/product-fixtures";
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

test("生産者は、商品を下書きに保存し、足りない項目を直して公開し、公開した商品を直せる(FR-020、FR-311、FR-312、FR-314、FR-320〜FR-322、FR-328〜FR-331)", async ({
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

  // お客さんの都合の返品は、初めから「受けない」を選んである(何もしなくても、お客さんの都合の返品を断れる)。
  await expect(
    main
      .getByRole("group", { name: "お客さんの都合の返品" })
      .getByRole("radio", { name: "受けない" }),
  ).toBeChecked();

  // 項目が空でも、下書きに保存できる(FR-311)。
  await main.getByRole("button", { name: "下書きに保存する" }).click();
  await expect(page).toHaveURL(
    /\/producer\/products\/[0-9a-f-]{36}\?result=draft_saved$/,
  );
  await expect(
    visibleMain(page).getByRole("heading", {
      level: 1,
      name: "下書きの商品を編集する",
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
  await expect(
    form.getByText("公開するには、写真を1枚以上入れてください。"),
  ).toBeVisible();
  // 商品の名前、価格、在庫の数
  await expect(form.getByText("公開するには、入力してください。")).toHaveCount(
    3,
  );
  // 消費税の税率、受け渡しの方法
  await expect(form.getByText("公開するには、選んでください。")).toHaveCount(2);

  // 写真を選ぶと、その場で送る(FR-328、SYS-025)。読めないファイルは加えず、理由を示す。
  const landscape = await createPhotoWithLocation(page, {
    width: 3000,
    height: 1500,
    color: "#d9a520",
  });
  const small = await createPhotoWithLocation(page, {
    width: 400,
    height: 300,
    color: "#3f7a1d",
  });
  expect(landscape.includes("Exif")).toBe(true);
  await form.locator("#product-photos").setInputFiles([
    { name: "1.jpg", mimeType: "image/jpeg", buffer: landscape },
    { name: "2.jpg", mimeType: "image/jpeg", buffer: small },
    { name: "memo.txt", mimeType: "text/plain", buffer: Buffer.from("memo") },
  ]);
  await expect(
    form.getByText(
      "「memo.txt」は、写真として読み込めません。JPEG か PNG の写真を選んでください。",
    ),
  ).toBeVisible();
  await expect(form.getByRole("img", { name: /枚目の写真$/ })).toHaveCount(2);

  // 置いた写真に、撮影した場所の情報は入っていない。向きは直し、長い辺は 2048px までに縮める(FR-330)。
  const paths = await photoPaths(form);
  const stored = await createTestSupabase()
    .storage.from(PRODUCT_PHOTO_BUCKET)
    .download(paths[0]);
  expect(stored.error).toBeNull();
  const jpeg = Buffer.from(await stored.data!.arrayBuffer());
  expect(jpeg.includes("Exif")).toBe(false);
  expect(readJpegSize(jpeg)).toEqual({ width: 1024, height: 2048 });

  // 写真を押したまま動かすと、順番が変わる。マウスは画面の中しか押せないため、先に写真を画面に入れる。
  await form.getByRole("img", { name: "2枚目の写真" }).scrollIntoViewIfNeeded();
  const from = (await form
    .getByRole("img", { name: "2枚目の写真" })
    .boundingBox())!;
  const to = (await form
    .getByRole("img", { name: "1枚目の写真" })
    .boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
    steps: 12,
  });
  await page.mouse.up();
  await expect.poll(() => photoPaths(form)).toEqual([paths[1], paths[0]]);

  // キーボードでは、写真に移り、スペースキーで持ち、矢印キーで動かし、スペースキーで置く。「前へ」「後ろへ」のボタンは、ない。
  await expect(
    form.getByRole("button", { name: /^(前へ|後ろへ)$/ }),
  ).toHaveCount(0);
  await liftAndMoveWithKeyboard(
    page,
    form.getByRole("button", { name: "1枚目の写真の順番を変える" }),
    "ArrowRight",
    ["2枚のうち2枚目です。"],
  );
  await dropWithKeyboard(page);
  await expect.poll(() => photoPaths(form)).toEqual([paths[0], paths[1]]);
  // 持ったあとに Esc キーを押すと、順番は変わらない。
  await liftAndMoveWithKeyboard(
    page,
    form.getByRole("button", { name: "1枚目の写真の順番を変える" }),
    "ArrowRight",
    ["2枚のうち2枚目です。"],
  );
  await page.keyboard.press("Escape");
  await expectSortAnnouncement(page, "写真を動かすのを、やめました。");
  expect(await photoPaths(form)).toEqual([paths[0], paths[1]]);
  await liftAndMoveWithKeyboard(
    page,
    form.getByRole("button", { name: "2枚目の写真の順番を変える" }),
    "ArrowLeft",
    ["2枚のうち1枚目です。"],
  );
  await dropWithKeyboard(page);
  await expect.poll(() => photoPaths(form)).toEqual([paths[1], paths[0]]);

  // 価格を入れると、その場で、手数料と受け取る額を示す(FR-320)。
  await form
    .getByRole("textbox", { name: "商品の名前" })
    .fill("朝どりの とうもろこし");
  await form.getByRole("textbox", { name: "在庫の数" }).fill("10");
  // 受け渡しを決めてから、税率と価格を入れる(画面の欄の順。Issue #454)。
  await expect(form.getByRole("radio", { name: "店頭で渡す" })).toBeVisible();
  await form.getByRole("radio", { name: "発送する" }).check();
  // 価格の説明は、送料の決め方で変わる。送料無料のときは、送料の分も価格に含めることを示す。
  await form.getByRole("radio", { name: "送料無料" }).check();
  await expect(
    form.getByText("送料無料のため、送料の分も、この価格に含めてください。"),
  ).toBeVisible();
  await form.getByRole("radio", { name: "全国一律" }).check();
  await expect(
    form.getByText("送料は含めません(お客さんが、別に払います)。"),
  ).toBeVisible();
  await form.getByRole("textbox", { name: "送料の額(税込)" }).fill("500");
  // 数量の上限は、最初は空で、入れなくても公開できる(FR-025、FR-036)。まとめて買うと送料無料になる数を入れる(FR-346)。
  await expect(
    form.getByRole("textbox", { name: "1回の注文で買える数の上限" }),
  ).toHaveValue("");
  await form
    .getByRole("textbox", { name: "まとめて買うと送料無料になる数" })
    .fill("3");
  const payout = form.getByRole("region", { name: "受け取る額の内訳" });
  await form.getByRole("textbox", { name: "価格(税込)" }).fill("1000");
  // 税率が「対象外」のときは、消費税の額を示さない。
  await form.getByRole("radio", { name: "対象外" }).check();
  await expect(payout.getByText("¥1,291")).toBeVisible();
  await expect(payout.getByText(/うち消費税/)).toHaveCount(0);
  await form.getByRole("radio", { name: "8%" }).check();
  // 価格に含まれる消費税は、1000 × 8 ÷ 108 = 74.07… を切り捨てた額
  await expect(payout.getByText("うち消費税(8%)")).toBeVisible();
  await expect(payout.getByText("¥74", { exact: true })).toBeVisible();
  await expect(payout.getByText("送料(お客さんが払う額)")).toBeVisible();
  // 販売手数料は、決済手数料 (1000 + 500) × 3.96% = 59.4 と、アプリケーション手数料 1000 × 15% = 150 を足した額
  await expect(payout.getByText("− ¥209")).toBeVisible();
  await expect(payout.getByText("¥1,291")).toBeVisible();
  await expect(
    payout.getByText(/運送会社に払う送料は、この額から、あなたが払います。/),
  ).toBeVisible();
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
  // 返品の手数料の欄は、返品を「受ける」にした、送料が0円の注文がありうる商品にだけ出る(FR-347)。
  // この商品は、全国一律で、3本以上の注文が送料無料になる。
  const returns = form.getByRole("group", { name: "お客さんの都合の返品" });
  const returnFee = form.getByRole("textbox", { name: "返品の手数料" });
  await expect(returnFee).toHaveCount(0);
  await returns.getByRole("radio", { name: "受ける" }).check();
  await expect(returnFee).toBeVisible();
  // 価格(1,000円)より大きい額は、保存しない。
  await returnFee.fill("1001");
  await publish.click();
  await expect(
    form.getByText("価格より大きい額です。価格以下の額にしてください。"),
  ).toBeVisible();
  await returnFee.fill("800");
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
  await published.getByRole("link", { name: "この商品を編集する" }).click();
  const edit = visibleMain(page);
  await expect(
    edit.getByRole("heading", { level: 1, name: "公開中の商品を編集する" }),
  ).toBeVisible();
  await expect(edit.getByRole("radio", { name: "店頭で渡す" })).toBeDisabled();
  await expect(edit.getByRole("textbox", { name: "商品の名前" })).toHaveValue(
    "朝どりの とうもろこし",
  );
  await expect(edit.getByRole("textbox", { name: "数え方" })).toHaveValue("本");
  await expect(
    edit.getByRole("textbox", { name: "1回の注文で買える数の上限" }),
  ).toHaveValue("");
  await expect(
    edit.getByRole("textbox", { name: "まとめて買うと送料無料になる数" }),
  ).toHaveValue("3");
  await expect(edit.getByRole("textbox", { name: "返品の手数料" })).toHaveValue(
    "800",
  );
  // 保存した写真を、並べた順のまま示す。画像は、Next.js の画像の変換を通して出す(OPS-002)。
  expect(await photoPaths(edit)).toEqual([paths[1], paths[0]]);
  await expect
    .poll(() =>
      edit
        .getByRole("img", { name: "1枚目の写真" })
        .evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBeGreaterThan(0);
  await edit.getByRole("textbox", { name: "商品の名前" }).fill("");
  await edit.getByRole("button", { name: "変更を保存する" }).click();
  await expect(
    edit.getByText(
      "公開した商品は、必須の項目を空にできません。入力していない項目が1つあります。",
    ),
  ).toBeVisible();

  // 公開した商品の写真は、0枚にできない(FR-036)。
  await edit
    .getByRole("textbox", { name: "商品の名前" })
    .fill("朝どりの とうもろこし");
  await edit.getByRole("button", { name: "1枚目の写真を削除する" }).click();
  await edit.getByRole("button", { name: "1枚目の写真を削除する" }).click();
  await edit.getByRole("button", { name: "変更を保存する" }).click();
  await expect(
    edit.getByText("公開するには、写真を1枚以上入れてください。"),
  ).toBeVisible();
  await edit
    .locator("#product-photos")
    .setInputFiles({ name: "3.jpg", mimeType: "image/jpeg", buffer: small });
  await expect(edit.getByRole("img", { name: "1枚目の写真" })).toBeVisible();

  // 必須の項目を入れれば、保存できる。
  await edit
    .getByRole("textbox", { name: "商品の名前" })
    .fill("朝どりの とうもろこし 3本");
  await edit.getByRole("button", { name: "変更を保存する" }).click();
  await expect(page).toHaveURL(/\?result=saved$/);
  await expect(
    visibleMain(page).getByRole("textbox", { name: "商品の名前" }),
  ).toHaveValue("朝どりの とうもろこし 3本");

  // 商品の一覧のカードに、1枚目の写真を示す。コピーした下書きは、写真を引き継ぐ(FR-313)。
  const saved = await photoPaths(visibleMain(page));
  expect(saved).toHaveLength(1);
  await page.goto("/producer/products");
  await expect(
    visibleMain(page)
      .getByRole("listitem")
      .filter({ hasText: "朝どりの とうもろこし 3本" })
      .locator("img"),
  ).toHaveAttribute("src", new RegExp(encodeURIComponent(saved[0])));
  await visibleMain(page).getByRole("button", { name: "コピーする" }).click();
  await expect(page).toHaveURL(/\?result=copied$/);
  // URL が変わった直後は、まだフォームが出ていないことがあるため、写真が出るまで待つ。
  await expect.poll(() => photoPaths(visibleMain(page))).toEqual(saved);
});

// 長い画面のため、押したあとに結果が画面の外に出ると、反応がないように見える(Issue #417)。
for (const { device, viewport } of [
  { device: "スマートフォン", viewport: { width: 390, height: 844 } },
  { device: "パソコン", viewport: { width: 1280, height: 720 } },
]) {
  test(`${device}の幅で、送信のボタンを押した直後に、保存の結果と直す欄の名前が画面の中に見える`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    const producer = await createProducer(createTestSupabase(), { password });
    await setProducerLegalNotice(producer.producerId, {
      sellerName: "テスト 農園",
      postalCode: "4370215",
      prefectureCode: 22,
      addressLine: "周智郡森町森1-1",
      phone: "0538111111",
      shippingPrefectureCode: 22,
    });
    const productId = await createProduct(producer.producerId, {
      name: "売っている おにぎり",
      status: "published",
      stock: 12,
    });
    await logInAsMember(page, producer.email, password);
    await expect(page).toHaveURL(/\/second-factor(\?|$)/);
    await enrollFirstFactor(page, producer.email);

    // 下書きに保存する。
    await page.goto("/producer/products/new");
    const main = visibleMain(page);
    await main.getByRole("button", { name: "下書きに保存する" }).click();
    await expect(page).toHaveURL(/\?result=draft_saved$/);
    await expect(
      main.getByText("下書きに保存しました。お客さんには、まだ見えません。"),
    ).toBeInViewport({ ratio: 1 });

    // 公開に足りない項目があるとき。帯に項目の名前を並べ、押すと、その欄に移る。
    const publish = main.getByRole("button", { name: "この内容で公開する" });
    await main.getByRole("checkbox", { name: /^この商品を作って売る/ }).check();
    await publish.click();
    const alert = main.getByRole("alert");
    await expect(alert).toContainText("まだ公開していません。");
    await expect(alert).toBeInViewport({ ratio: 1 });
    await expect(publish).toBeInViewport({ ratio: 1 });
    await expect(alert.getByRole("link")).toHaveText([
      "商品の写真",
      "商品の名前",
      "在庫の数",
      "受け渡しの方法",
      "消費税の税率",
      "価格(税込)",
    ]);
    await alert.getByRole("link", { name: "消費税の税率" }).click();
    const taxRate = main.getByRole("group", { name: "消費税の税率" });
    await expect(taxRate.getByRole("radio").first()).toBeFocused();
    await expect(taxRate.getByRole("radio").first()).toBeInViewport();
    await alert.getByRole("link", { name: "価格(税込)" }).click();
    const price = main.getByRole("textbox", { name: "価格(税込)" });
    await expect(price).toBeFocused();
    await expect(price).toBeInViewport({ ratio: 1 });

    // 値を入れた欄と選んだ欄は、送り直す前に、赤い文字も帯の名前も消える。
    await expect(price).toHaveAttribute("aria-invalid", "true");
    await price.fill("1000");
    await expect(price).toHaveAttribute("aria-invalid", "false");
    await main.getByRole("radio", { name: "8%" }).check();
    await expect(
      taxRate.getByText("公開するには、選んでください。"),
    ).toHaveCount(0);
    await expect(alert.getByRole("link")).toHaveText([
      "商品の写真",
      "商品の名前",
      "在庫の数",
      "受け渡しの方法",
    ]);

    // 改行のある説明が長すぎるときも、保存していないことを示す。
    const description = main.getByRole("textbox", { name: "説明" });
    await description.fill(`▼ 量\n\n${"あ".repeat(3000)}`);
    await main.getByRole("button", { name: "下書きに保存する" }).click();
    await expect(alert.getByRole("link")).toHaveText(["説明"]);
    await expect(alert).toBeInViewport({ ratio: 1 });
    await expect(
      main.getByText("長すぎます。短くしてください。"),
    ).toBeVisible();

    // 公開中の商品の変更を保存する。
    await page.goto(`/producer/products/${productId}`);
    const name = main.getByRole("textbox", { name: "商品の名前" });
    const save = main.getByRole("button", { name: "変更を保存する" });
    await name.fill("");
    await save.click();
    await expect(alert.getByRole("link")).toHaveText(["商品の名前"]);
    await expect(alert).toBeInViewport({ ratio: 1 });
    await name.fill("売っている 大きなおにぎり");
    await expect(alert).toHaveCount(0);
    await save.click();
    await expect(page).toHaveURL(/\?result=saved$/);
    const saved = main.getByText("変更を保存しました。");
    await expect(saved).toBeInViewport({ ratio: 1 });
    await expect(save).toBeInViewport({ ratio: 1 });
    // 値を変えたら、まだ保存していないため、結果の文を消す。
    await name.fill("売っている 小さなおにぎり");
    await expect(saved).toHaveCount(0);
  });
}

// フォームに入っている写真の場所を、並び順のまま返す。
function photoPaths(form: Locator): Promise<string[]> {
  return form
    .locator('input[name="photoPaths"]')
    .evaluateAll((inputs) =>
      inputs.map((input) => (input as HTMLInputElement).value),
    );
}
