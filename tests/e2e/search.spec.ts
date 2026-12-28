import { expect, test } from "@playwright/test";

import {
  addProducerPageArticles,
  createProducer,
  setProducerPage,
} from "../support/producer-fixtures";
import { createProduct } from "../support/product-fixtures";
import { createTestSupabase } from "../support/supabase";

// 商品と森びとの検索(SCR-064)を、ログインしていない人が使えること(FR-297、FR-298)を、本番と同じビルドで確かめる
// (TST-003。Issue #442)。商品と森びとは、データベースに直接作る(TST-023)。
// 探し方(言葉の区切り方、上限、記号の扱い)、結果に出さないもの(下書き、森びとが非公開にした商品、準備中のページ、管理者が公開停止にしたページ)、
// 並ぶ順は、pgTAP のテスト(supabase/tests/database/search.test.sql)で確かめる。
// ほかのテストの商品と森びとが結果に混ざらないよう、テストごとに、ほかにない言葉で探す。

test.use({ actionTimeout: 10_000 });

// ほかのテストと重ならない言葉を作る。
function uniqueWord(prefix: string): string {
  return `${prefix}${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

const TAB_NAV = "検索の結果の切り替え";

test("ログインしていない人が、ページの上の枠の検索の欄から探すと、商品と森びとが、件数付きのタブに分かれて出る(FR-297、FR-298)", async ({
  page,
}) => {
  const word = uniqueWord("さがす");
  const db = createTestSupabase();
  const producer = await createProducer(db);
  await setProducerPage(producer.producerId, {
    displayName: `${word}珈琲`,
    offerings: "自家焙煎のコーヒー豆",
  });
  const other = await createProducer(db);
  await setProducerPage(other.producerId, { displayName: "記事で見つかる店" });
  await addProducerPageArticles(other.producerId, [
    { heading: "朝の仕込み", body: `${word}の話です。` },
  ]);
  const byName = await createProduct(producer.producerId, {
    name: `${word}ブレンド`,
    status: "published",
  });
  const byDescription = await createProduct(producer.producerId, {
    name: "説明で見つかる豆",
    description: `${word}と書いた説明です。`,
    status: "published",
  });
  await createProduct(producer.producerId, {
    name: `${word}の下書き`,
    status: "draft",
  });

  // トップページの、ページの上の枠の検索の欄から探す。
  await page.goto("/");
  const box = page
    .getByRole("banner")
    .getByRole("searchbox", { name: "商品と森びとを探す" });
  await box.fill(`  ${word}　`);
  await box.press("Enter");

  await expect(page).toHaveURL(/\/search\?q=/);
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { level: 1, name: `「${word}」の検索結果` }),
  ).toBeVisible();
  // 商品が1件でもあれば、「商品」のタブを開く。
  const tabs = main.getByRole("navigation", { name: TAB_NAV });
  await expect(tabs.getByRole("link")).toHaveText(["商品(2件)", "森びと(2人)"]);
  await expect(tabs.getByRole("link", { name: "商品" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  // 結果のページには、タブ「ホーム」「商品」「森びと」を出さない。
  await expect(
    page.getByRole("navigation", { name: "一覧の切り替え" }),
  ).toHaveCount(0);
  // 名前にある商品と、説明にある商品が出る。下書きは出ない。
  const productLinks = main.locator('li a[href^="/products/"]');
  await expect(productLinks).toHaveCount(2);
  await expect(main.locator(`a[href="/products/${byName}"]`)).toBeVisible();
  await expect(
    main.locator(`a[href="/products/${byDescription}"]`),
  ).toBeVisible();
  // 検索の欄には、探した言葉が残る。
  await expect(box).toHaveValue(word);

  // 「森びと」のタブを開く。表示名にある森びとと、記事の本文にある森びとが出る。
  await tabs.getByRole("link", { name: "森びと" }).click();
  await expect(page).toHaveURL(/tab=producers/);
  await expect(tabs.getByRole("link", { name: "森びと" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(main.locator('li > a[href^="/producers/"]')).toHaveCount(2);
  await expect(
    main.locator(`li > a[href="/producers/${other.producerId}"]`),
  ).toBeVisible();
  // カードを押すと、その森びとのページが開く。
  await main
    .locator(`li > a[href="/producers/${producer.producerId}"]`)
    .click();
  await expect(page).toHaveURL(
    new RegExp(`/producers/${producer.producerId}$`),
  );
  // 結果のページを離れると、検索の欄は空に戻る。
  await expect(
    page
      .getByRole("banner")
      .getByRole("searchbox", { name: "商品と森びとを探す" }),
  ).toHaveValue("");
});

test("商品が0件で、森びとが見つかったときは、「森びと」のタブを開く。どちらも見つからないときは、見つからないことと、一覧へのリンクを示す(FR-298)", async ({
  page,
}) => {
  const word = uniqueWord("みせ");
  const producer = await createProducer(createTestSupabase());
  await setProducerPage(producer.producerId, { displayName: `${word}商店` });

  await page.goto(`/search?q=${encodeURIComponent(word)}`);
  const main = page.getByRole("main");
  const tabs = main.getByRole("navigation", { name: TAB_NAV });
  await expect(tabs.getByRole("link")).toHaveText(["商品(0件)", "森びと(1人)"]);
  await expect(tabs.getByRole("link", { name: "森びと" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(
    main.locator(`li > a[href="/producers/${producer.producerId}"]`),
  ).toBeVisible();

  // 「商品」のタブを押すと、商品は見つからなかったことを示す(森びとのタブには、戻らない)。
  await tabs.getByRole("link", { name: "商品" }).click();
  await expect(
    main.getByText(`「${word}」に合う商品は、見つかりませんでした。`),
  ).toBeVisible();

  // どちらも見つからない言葉。
  const missing = uniqueWord("ないもの");
  await page.goto(`/search?q=${encodeURIComponent(missing)}`);
  await expect(
    main.getByText(
      `「${missing}」に合う商品と森びとは、見つかりませんでした。`,
    ),
  ).toBeVisible();
  await expect(tabs.getByRole("link")).toHaveText(["商品(0件)", "森びと(0人)"]);
  await main.getByRole("link", { name: "すべての森びとを見る" }).click();
  await expect(page).toHaveURL(/\/producers$/);
});

test("探す言葉がないとき、50文字を超えるとき、言葉が5つを超えるときは、検索せずに、理由を示す(FR-297)", async ({
  page,
}) => {
  const main = page.getByRole("main");
  await page.goto("/search");
  await expect(main.getByText("探す言葉を入れてください。")).toBeVisible();
  await page.goto("/search?q=%E3%80%80+");
  await expect(main.getByText("探す言葉を入れてください。")).toBeVisible();
  await page.goto(`/search?q=${encodeURIComponent("あ".repeat(51))}`);
  await expect(
    main.getByText("探す言葉は、50文字までにしてください。"),
  ).toBeVisible();
  await page.goto("/search?q=a+b+c+d+e+f");
  await expect(
    main.getByText("空白で区切る言葉は、5つまでにしてください。"),
  ).toBeVisible();
  // 件数付きのタブは出さない。
  await expect(main.getByRole("navigation", { name: TAB_NAV })).toHaveCount(0);
});

test("タブとページの番号が決まった形でないときは、その言葉の最初のページを開き直す", async ({
  page,
}) => {
  const word = uniqueWord("ばんごう");
  for (const query of ["tab=abc", "tab=products&page=abc", "page=2"]) {
    await page.goto(`/search?q=${encodeURIComponent(word)}&${query}`);
    await expect(page).toHaveURL(
      new RegExp(`/search\\?q=${encodeURIComponent(word)}$`),
    );
  }
  // 結果のないタブの、2ページ目を開くと、最初のページを開き直す。
  await page.goto(`/search?q=${encodeURIComponent(word)}&tab=producers&page=3`);
  await expect(page).toHaveURL(/tab=producers$/);
});

test("ログインと会員の登録のページには、検索の欄を出さない。購入者の画面には出す(SCR-059)", async ({
  page,
}) => {
  for (const path of ["/login", "/signup"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("searchbox")).toHaveCount(0);
  }
  for (const path of ["/products", "/producers", "/terms"]) {
    await page.goto(path);
    await expect(
      page
        .getByRole("banner")
        .getByRole("searchbox", { name: "商品と森びとを探す" }),
    ).toBeVisible();
  }
});
