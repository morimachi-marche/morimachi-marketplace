import { expect, type Page, test } from "@playwright/test";

import {
  createProducer,
  removeProducerRole,
  setProducerPage,
} from "../support/producer-fixtures";
import { createTestSupabase } from "../support/supabase";

// 森びとの一覧(SCR-063)を、ログインしていない人が開けること(FR-296)を、本番と同じビルドで確かめる(TST-003。Issue #440)。
// 森びとは、データベースに直接作る(TST-023)。一覧に返す森びと(公開しているページだけ。管理者が公開停止にしたページを含めない)、
// 日替わりの並び、読む件数は、pgTAP のテスト(supabase/tests/database/producer_list_public.test.sql)で確かめる。
// 画像は、ファイルのない場所を入れる(画像そのものは、tests/e2e/producer-profile.spec.ts で、画面から送って確かめる)。
// ほかのテストが作った森びとも並ぶため、探す森びとは、ページを送りながら探す。

test.use({ actionTimeout: 10_000 });

// 森びとの一覧のページを開く。ページの中身(HTML)が届いたら先に進み、画像の読み込みは待たない。
// テストの道具が入れるプロフィール画像は、ファイルのない場所で、読み込みに失敗する。1ページに24枚あり、すべてのページで
// 読み込みの終わりを待つと、ほかのテストと同時に動いたときに、テストの制限時間(30秒)を超えることがある。
// 一覧は、あとから届く部分(Suspense)の中にあり、最後のページを超えたときの開き直しも、その中で起きる。
// 見出しが出るまで待ってから、URL とカードを読む。
async function gotoListPage(page: Page, number: number): Promise<void> {
  await page.goto(`/producers?page=${number}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(
    page.getByRole("heading", { level: 1, name: "すべての森びと" }),
  ).toBeVisible();
}

// 森びとの一覧のすべてのページを開き、並んでいる森びとのカードの行き先を集める。
async function listedProducerPaths(page: Page): Promise<string[]> {
  const paths: string[] = [];
  for (let number = 1; number <= 50; number += 1) {
    await gotoListPage(page, number);
    // 最後のページを超えると、最後のページを開き直す。
    if (number > 1 && !page.url().endsWith(`?page=${number}`)) {
      break;
    }
    paths.push(
      ...(await page
        .getByRole("main")
        .locator('li > a[href^="/producers/"]')
        .evaluateAll((links) =>
          links.map((link) => link.getAttribute("href") ?? ""),
        )),
    );
  }
  return paths;
}

// 森びとのカードが並んでいるページを開く。ほかのテストが森びとを足すと、ページがずれるため、見つかるまで探し直す。
async function openPageListing(page: Page, producerId: string): Promise<void> {
  const card = page
    .getByRole("main")
    .locator(`li > a[href="/producers/${producerId}"]`);
  await expect(async () => {
    for (let number = 1; number <= 50; number += 1) {
      await gotoListPage(page, number);
      if (number > 1 && !page.url().endsWith(`?page=${number}`)) {
        break;
      }
      if ((await card.count()) > 0) {
        return;
      }
    }
    throw new Error("森びとのカードが、一覧にありません。");
  }).toPass();
}

test("ログインしていない人が、森びとの一覧を開き、カードから森びとのページに移れる。支払いの受け付けが有効でない森びとも並ぶ(FR-296、FR-332)", async ({
  page,
}) => {
  // 作ったばかりの森びとは、Stripe が支払いの受け付けを有効にしておらず、商品もない。
  const producer = await createProducer(createTestSupabase());
  await setProducerPage(producer.producerId, {
    displayName: "一覧のテスト珈琲",
    offerings: "自家焙煎のコーヒー豆",
    introduction: "森町で焙煎しています。\n\n店でも飲めます。",
  });

  await openPageListing(page, producer.producerId);
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { level: 1, name: "すべての森びと" }),
  ).toBeVisible();
  // タブは「森びと」を選んだ形にする(SCR-059)。
  const tabs = page.getByRole("navigation", { name: "一覧の切り替え" });
  await expect(tabs.getByRole("link")).toHaveText(["ホーム", "商品", "森びと"]);
  await expect(tabs.getByRole("link", { name: "森びと" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  // カードに、売っているもの、表示名、紹介文の冒頭を、この順に示す。紹介文の改行は、空白にする。
  const card = main.locator(`li > a[href="/producers/${producer.producerId}"]`);
  await expect(card.locator("p")).toHaveText([
    "自家焙煎のコーヒー豆",
    "一覧のテスト珈琲",
    "森町で焙煎しています。 店でも飲めます。",
  ]);
  // 画像は、プロフィール画像を、Next.js の画像の変換を通して出す(OPS-002)。
  await expect(card.locator("img")).toHaveAttribute(
    "src",
    /^\/_next\/image\?url=/,
  );

  // カードを押すと、その森びとのページが開く。
  await card.click();
  await expect(page).toHaveURL(
    new RegExp(`/producers/${producer.producerId}$`),
  );
  await expect(
    page
      .getByRole("main")
      .getByRole("heading", { level: 1, name: "一覧のテスト珈琲" }),
  ).toBeVisible();
});

test("準備中のページの森びと(プロフィール画像がない)と、役割が外れた森びとは、森びとの一覧に並ばない(FR-163、FR-294)", async ({
  page,
}) => {
  const db = createTestSupabase();
  const listed = await createProducer(db);
  await setProducerPage(listed.producerId, { displayName: "並ぶ店" });
  const preparing = await createProducer(db);
  await setProducerPage(preparing.producerId, {
    displayName: "プロフィール画像のない店",
    hasProfilePhoto: false,
  });
  const removed = await createProducer(db);
  await setProducerPage(removed.producerId, { displayName: "外れる店" });
  await removeProducerRole(removed.producerId);

  // 並ぶ森びとが出ていることを確かめてから、並ばない森びとを確かめる。
  await openPageListing(page, listed.producerId);
  const paths = await listedProducerPaths(page);
  expect(paths).not.toContain(`/producers/${preparing.producerId}`);
  expect(paths).not.toContain(`/producers/${removed.producerId}`);
});

test("ページの番号の形でない値で開くと、森びとの一覧の最初のページを開き直す", async ({
  page,
}) => {
  await page.goto("/producers?page=abc");
  await expect(page).toHaveURL(/\/producers$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "すべての森びと" }),
  ).toBeVisible();
});
