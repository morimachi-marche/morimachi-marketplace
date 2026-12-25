import { expect, type Page, test } from "@playwright/test";

import { enrollFirstFactor, logInAsMember } from "../support/e2e-member";
import {
  dropWithKeyboard,
  expectSortAnnouncement,
  liftAndMoveWithKeyboard,
} from "../support/e2e-sortable";
import { createPhotoWithLocation } from "../support/photo";
import {
  addProducerPageArticles,
  createProducer,
  setProducerPage,
} from "../support/producer-fixtures";
import { createTestSupabase } from "../support/supabase";

// 生産者のページの紹介の記事(こだわり。FR-291)を、生産者が登録し、更新し、並べ替え、削除する流れと、公開している生産者の
// ページ(SCR-010)に「こだわり」として出ること(FR-295)を、本番と同じビルドで、画面から確かめる(基本設計書の TST-003。Issue #419)。
// 生産者は、データベースに直接作る(TST-023)。行ごとの決まり、10件の上限、書き込みの関数の確かめは、pgTAP のテスト
// (supabase/tests/database/producer_page_articles.test.sql)で行う。

const password = "correct-horse-battery";

test.use({ actionTimeout: 10_000 });

// 文で探すときは、表示しているページの main の中だけを探す(Next.js は、前のページを隠したまま残すため)。
function visibleMain(page: Page) {
  return page.getByRole("main");
}

async function logInAsProducer(page: Page) {
  const producer = await createProducer(createTestSupabase(), { password });
  await logInAsMember(page, producer.email, password);
  await expect(page).toHaveURL(/\/second-factor(\?|$)/);
  await enrollFirstFactor(page, producer.email);
  return producer;
}

const LONG_BODY = `${"注文を受けてから、その日のうちに焙煎します。".repeat(12)}\n最後の行です。`;

test("生産者は、紹介の記事を登録し、更新し、並べ替え、削除でき、公開しているページに「こだわり」として出る(FR-291、FR-295)", async ({
  page,
}) => {
  const producer = await logInAsProducer(page);
  await setProducerPage(producer.producerId, { displayName: "見本珈琲" });
  await addProducerPageArticles(producer.producerId, [
    { heading: "二つ目の記事", body: "二つ目の本文です。" },
    { heading: "三つ目の記事", body: "三つ目の本文です。" },
  ]);

  // 森びとの情報の画面から、記事の一覧を開く。
  await page.goto("/producer/profile");
  const entry = page.getByRole("region", { name: "こだわりの記事" });
  await expect(entry.getByText("2件を登録しています。")).toBeVisible();
  await entry.getByRole("link", { name: "記事を登録・編集する" }).click();
  await expect(page).toHaveURL(/\/producer\/profile\/articles$/);
  const main = visibleMain(page);
  const list = main.getByRole("list", { name: "記事" });
  await expect(list.getByRole("listitem")).toHaveText([
    /^二つ目の記事/,
    /^三つ目の記事/,
  ]);

  // 何も入れずに送ると、保存せず、足りない項目を、送信のボタンのすぐ上に並べる。
  await main.getByRole("link", { name: "記事を登録する" }).click();
  await expect(page).toHaveURL(/\/producer\/profile\/articles\/new$/);
  const save = main.getByRole("button", { name: "記事を登録する" });
  await save.click();
  const alert = main.getByRole("alert");
  await expect(alert).toContainText("入力していない必須の項目が3つあります。");
  await expect(alert.getByRole("link")).toHaveText(["画像", "見出し", "本文"]);
  await expect(main.getByText("画像を選んでください。")).toBeVisible();

  // 画像を選ぶと、その場で送り、枠に示す。3つを入れて送ると、一覧のいちばん後ろに加わる。
  const photo = await createPhotoWithLocation(page, {
    width: 800,
    height: 600,
    color: "#3f7a1d",
  });
  await main.getByLabel("画像", { exact: true }).setInputFiles({
    name: "article.jpg",
    mimeType: "image/jpeg",
    buffer: photo,
  });
  await expect(
    main.getByRole("img", { name: "登録する記事の画像" }),
  ).toBeVisible();
  await main
    .getByRole("textbox", { name: "見出し" })
    .fill("画面から入れた記事");
  await main.getByRole("textbox", { name: "本文" }).fill(LONG_BODY);
  await expect(alert).toHaveCount(0);
  await save.click();
  await expect(page).toHaveURL(
    /\/producer\/profile\/articles\?result=created$/,
  );
  await expect(
    visibleMain(page)
      .getByRole("status")
      .filter({ hasText: "記事を登録しました。" }),
  ).toBeVisible();
  const items = visibleMain(page)
    .getByRole("list", { name: "記事" })
    .getByRole("listitem");
  await expect(items).toHaveText([
    /^二つ目の記事/,
    /^三つ目の記事/,
    /^画面から入れた記事/,
  ]);

  // 「↑」「↓」のボタンは、ない。
  await expect(
    visibleMain(page).getByRole("button", { name: /へ動かす$/ }),
  ).toHaveCount(0);

  // キーボードで、つまみに移り、スペースキーで持ち、矢印キーで動かし、スペースキーで置く。ページを移らずに、その場で並べ直し、
  // 動かした記事のつまみに戻る。
  const entered = visibleMain(page).getByRole("button", {
    name: "「画面から入れた記事」の順番を変える",
  });
  await liftAndMoveWithKeyboard(page, entered, "ArrowUp", [
    "3件のうち2番目です。",
    "3件のうち1番目です。",
  ]);
  await dropWithKeyboard(page);
  await expect(items).toHaveText([
    /^画面から入れた記事/,
    /^二つ目の記事/,
    /^三つ目の記事/,
  ]);
  // 保存の間は、つまみを押せない。保存が終わると、動かした記事のつまみに戻る。
  await expect(entered).toBeEnabled();
  await expect(entered).toBeFocused();
  await expect(page).toHaveURL(
    /\/producer\/profile\/articles\?result=created$/,
  );
  // 持ったあとに Esc キーを押すと、順は変わらない。
  await liftAndMoveWithKeyboard(page, entered, "ArrowDown", [
    "3件のうち2番目です。",
  ]);
  await page.keyboard.press("Escape");
  await expectSortAnnouncement(
    page,
    "「画面から入れた記事」を動かすのを、やめました。",
  );
  await expect(items).toHaveText([
    /^画面から入れた記事/,
    /^二つ目の記事/,
    /^三つ目の記事/,
  ]);
  const third = visibleMain(page).getByRole("button", {
    name: "「三つ目の記事」の順番を変える",
  });
  await liftAndMoveWithKeyboard(page, third, "ArrowUp", [
    "3件のうち2番目です。",
  ]);
  await dropWithKeyboard(page);
  await expect(items).toHaveText([
    /^画面から入れた記事/,
    /^三つ目の記事/,
    /^二つ目の記事/,
  ]);
  await expect(third).toBeEnabled();

  // つまみを押したまま動かすと、間の記事がずれる。開き直しても、動かした順のままである。
  const handles = visibleMain(page).locator("[data-drag-handle]");
  await expect(async () => {
    await handles.nth(2).scrollIntoViewIfNeeded();
    const from = (await handles.nth(2).boundingBox())!;
    const to = (await handles.nth(0).boundingBox())!;
    const x = from.x + from.width / 2;
    await page.mouse.move(x, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(x, from.y + from.height / 2 - 20, { steps: 4 });
    await page.mouse.move(x, to.y + 10, { steps: 12 });
    await page.mouse.up();
    await expect(items).toHaveText(
      [/^二つ目の記事/, /^画面から入れた記事/, /^三つ目の記事/],
      { timeout: 3_000 },
    );
  }).toPass();
  // 動かした順は、保存が終わる前に画面に出る。保存の間は、つまみを押せないため、押せるようになるのを待ってから、開き直す。
  await expect(handles.first()).toBeEnabled();
  await page.reload();
  const reloaded = visibleMain(page)
    .getByRole("list", { name: "記事" })
    .getByRole("listitem");
  await expect(reloaded).toHaveText([
    /^二つ目の記事/,
    /^画面から入れた記事/,
    /^三つ目の記事/,
  ]);

  // 行を押すと、編集の画面を開く。画像を選び直さなくても、保存できる。
  await reloaded.nth(2).getByRole("link").click();
  await expect(page).toHaveURL(/\/producer\/profile\/articles\/[0-9a-f-]{36}$/);
  const heading = visibleMain(page).getByRole("textbox", { name: "見出し" });
  await expect(heading).toHaveValue("三つ目の記事");
  await heading.fill("直した記事");
  await visibleMain(page)
    .getByRole("button", { name: "変更を保存する" })
    .click();
  await expect(page).toHaveURL(
    /\/producer\/profile\/articles\?result=updated$/,
  );
  await expect(
    visibleMain(page)
      .getByRole("status")
      .filter({ hasText: "記事の変更を保存しました。" }),
  ).toBeVisible();
  const updated = visibleMain(page)
    .getByRole("list", { name: "記事" })
    .getByRole("listitem");
  await expect(updated).toHaveText([
    /^二つ目の記事/,
    /^画面から入れた記事/,
    /^直した記事/,
  ]);

  // 削除は、編集の画面で行う。確かめを示し、キャンセルでは消さない。
  await updated.nth(0).getByRole("link").click();
  await expect(
    visibleMain(page).getByRole("textbox", { name: "見出し" }),
  ).toHaveValue("二つ目の記事");
  const remove = visibleMain(page).getByRole("button", {
    name: "この記事を削除する",
  });
  await remove.click();
  const confirm = visibleMain(page).getByRole("group", {
    name: "「二つ目の記事」の削除の確認",
  });
  await confirm.getByRole("button", { name: "キャンセル" }).click();
  await expect(confirm).toHaveCount(0);
  await remove.click();
  await confirm.getByRole("button", { name: "削除する" }).click();
  await expect(page).toHaveURL(
    /\/producer\/profile\/articles\?result=deleted$/,
  );
  await expect(
    visibleMain(page)
      .getByRole("status")
      .filter({ hasText: "記事を削除しました。" }),
  ).toBeVisible();
  await expect(
    visibleMain(page).getByRole("list", { name: "記事" }).getByRole("listitem"),
  ).toHaveText([/^画面から入れた記事/, /^直した記事/]);

  // 購入者が見るページに、「こだわり」として、並べた順に出る。画像は、Next.js の画像の変換を通して出す(OPS-002)。
  await page.goto(`/producers/${producer.producerId}`);
  const section = visibleMain(page).getByRole("region", { name: "こだわり" });
  await expect(section.getByRole("heading", { level: 3 })).toHaveText([
    "画面から入れた記事",
    "直した記事",
  ]);
  await expect
    .poll(() =>
      section
        .getByRole("img", { name: "画面から入れた記事の写真" })
        .evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBeGreaterThan(0);
});

test("公開している生産者のページは、記事を3件まで出し、「すべて見る」で残りを出す。長い本文は、「続きを読む」で開く(FR-295)", async ({
  page,
}) => {
  const db = createTestSupabase();
  const producer = await createProducer(db);
  await setProducerPage(producer.producerId, { displayName: "記事の多い店" });
  await addProducerPageArticles(producer.producerId, [
    { heading: "長い記事", body: LONG_BODY },
    { heading: "短い記事", body: "短い本文です。" },
    { heading: "三つ目", body: "本文3" },
    { heading: "四つ目", body: "本文4" },
    { heading: "五つ目", body: "本文5" },
  ]);

  await page.goto(`/producers/${producer.producerId}`);
  const section = page
    .getByRole("main")
    .getByRole("region", { name: "こだわり" });
  const headings = section.getByRole("heading", { level: 3 });
  await expect(headings).toHaveText(["長い記事", "短い記事", "三つ目"]);

  // 3行に収まらない本文にだけ、「続きを読む」を出す。開くと、最後の行まで見える。
  const articles = section.getByRole("article");
  const more = articles.nth(0).getByRole("button", { name: "続きを読む" });
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await expect(articles.nth(1).getByRole("button")).toHaveCount(0);
  const body = articles.nth(0).getByText("最後の行です。");
  const clamped = await body.evaluate((element) => element.clientHeight);
  await more.click();
  await expect(
    articles.nth(0).getByRole("button", { name: "閉じる" }),
  ).toHaveAttribute("aria-expanded", "true");
  expect(
    await body.evaluate((element) => element.clientHeight),
  ).toBeGreaterThan(clamped);

  // 4件以上あるときは、「すべて見る」で、残りを出す。
  await section
    .getByRole("button", { name: "こだわりをすべて見る(5件)" })
    .click();
  await expect(headings).toHaveText([
    "長い記事",
    "短い記事",
    "三つ目",
    "四つ目",
    "五つ目",
  ]);
  await expect(
    section.getByRole("button", { name: /こだわりをすべて見る/ }),
  ).toHaveCount(0);

  // 記事のない生産者のページには、「こだわり」の見出しも出さない(FR-295)。
  const plain = await createProducer(db);
  await setProducerPage(plain.producerId, { displayName: "記事のない店" });
  await page.goto(`/producers/${plain.producerId}`);
  await expect(
    page.getByRole("main").getByRole("heading", { name: "記事のない店" }),
  ).toBeVisible();
  await expect(
    page.getByRole("main").getByRole("heading", { name: "こだわり" }),
  ).toHaveCount(0);

  // 準備中のページには、記事を出さない(FR-294)。
  const preparing = await createProducer(db);
  await setProducerPage(preparing.producerId, {
    displayName: "準備中の店",
    hasCoverPhoto: false,
  });
  await addProducerPageArticles(preparing.producerId, [
    { heading: "準備中の記事", body: "まだ見せない本文" },
  ]);
  await page.goto(`/producers/${preparing.producerId}`);
  await expect(
    page.getByRole("main").getByText("この森びとのページは、準備中です。"),
  ).toBeVisible();
  await expect(page.getByText("準備中の記事")).toHaveCount(0);
});

test("記事が10件あるときは、登録の入口を出さず、登録の画面を開いても一覧に戻す。ほかの生産者の記事は開けない(FR-291、AUTH-039)", async ({
  page,
}) => {
  const other = await createProducer(createTestSupabase());
  const [otherArticleId] = await addProducerPageArticles(other.producerId, [
    { heading: "ほかの店の記事", body: "本文" },
  ]);
  const producer = await logInAsProducer(page);
  await addProducerPageArticles(
    producer.producerId,
    Array.from({ length: 10 }, (_, index) => ({
      heading: `記事${index + 1}`,
      body: "本文",
    })),
  );

  await page.goto("/producer/profile/articles");
  const main = visibleMain(page);
  await expect(
    main.getByRole("list", { name: "記事" }).getByRole("listitem"),
  ).toHaveCount(10);
  await expect(
    main.getByText("記事は10件まで登録できます。", { exact: false }),
  ).toBeVisible();
  await expect(main.getByRole("link", { name: "記事を登録する" })).toHaveCount(
    0,
  );
  await expect(
    main.getByRole("list", { name: "記事" }).getByText("ほかの店の記事"),
  ).toHaveCount(0);

  await page.goto("/producer/profile/articles/new");
  await expect(page).toHaveURL(/\/producer\/profile\/articles$/);

  // ほかの生産者の記事の id で、更新の画面を開いても、見つからないと示す。
  await page.goto(`/producer/profile/articles/${otherArticleId}`);
  await expect(
    visibleMain(page).getByRole("heading", { name: "ページが見つかりません" }),
  ).toBeVisible();
  await expect(page.getByText("ほかの店の記事")).toHaveCount(0);
});
