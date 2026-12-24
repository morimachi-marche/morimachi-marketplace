import { expect, type Locator, type Page, test } from "@playwright/test";

import { createMember, uniqueEmail } from "../support/account-fixtures";
import { createTestSupabase } from "../support/supabase";

// 送り先の住所(SCR-030。FR-153、FR-154)を、本番と同じビルドで、画面から確かめる(基本設計書の TST-003)。
// 会員は、テストの中で、ローカルの Supabase に作る(TST-023)。

const password = "correct-horse-battery";

// 入力欄は、getByRole で探す。Next.js は、前に開いたページ(送り先の追加)を見えない状態で残し、getByLabel は、
// その見えない入力欄を指すことがあるためである。getByRole は、見えない要素を除く。
// 操作(入力、クリック)が待ち続けたときに、テスト全体の時間切れではなく、どの操作で止まったかを示すため、
// 操作ごとの待ち時間を決める。
test.use({ actionTimeout: 10_000 });

async function fillAddress(
  page: Page,
  values: {
    recipientName: string;
    postalCode: string;
    prefecture: string;
    addressLine: string;
    phone: string;
  },
) {
  await page
    .getByRole("textbox", { name: "氏名", exact: true })
    .fill(values.recipientName);
  await page
    .getByRole("textbox", { name: "郵便番号", exact: true })
    .fill(values.postalCode);
  await page
    .getByRole("combobox", { name: "都道府県" })
    .selectOption({ label: values.prefecture });
  await page
    .getByRole("textbox", { name: "市区町村と番地", exact: true })
    .fill(values.addressLine);
  await page
    .getByRole("textbox", { name: "電話番号", exact: true })
    .fill(values.phone);
}

// いつもの送り先かを確かめる。いつもの送り先の行には印(「いつもの送り先」)があり、「いつもの送り先にする」の
// ボタンはない。ボタンの名前にも「いつもの送り先」が入るため、文字だけでは見分けない。
async function expectDefault(item: Locator, isDefault: boolean) {
  const button = item.getByRole("button", { name: "いつものお届け先にする" });
  if (isDefault) {
    await expect(button).toHaveCount(0);
    await expect(item).toContainText("いつものお届け先");
  } else {
    await expect(button).toBeVisible();
  }
}

test("2つ保存し、1つを更新し、いつもの送り先を替え、1つを消す(FR-153、FR-154)", async ({
  page,
}) => {
  const member = await createMember(createTestSupabase(), {
    email: uniqueEmail(),
    password,
  });

  await page.goto("/account/addresses");
  await expect(page).toHaveURL(/\/login\?next=%2Faccount%2Faddresses$/);
  await page.getByLabel("メールアドレス").fill(member.email);
  await page.getByLabel("パスワード").fill(password);
  await page.getByRole("button", { name: "ログインする" }).click();
  await expect(page).toHaveURL(/\/account\/addresses$/);
  await expect(page.getByText("保存したお届け先はありません。")).toBeVisible();

  // 最初の1つは、「いつもの送り先にする」に、はじめからチェックが入っている。
  await page.getByRole("link", { name: "お届け先を追加する" }).click();
  await expect(
    page.getByRole("checkbox", { name: "いつものお届け先にする" }),
  ).toBeChecked();
  await fillAddress(page, {
    recipientName: "自宅",
    postalCode: "100-0001",
    prefecture: "東京都",
    addressLine: "千代田区千代田1-1",
    phone: "03-1234-5678",
  });
  await page.getByRole("button", { name: "保存する" }).click();
  await expect(page.getByText("お届け先を保存しました。")).toBeVisible();
  await expectDefault(page.getByRole("listitem", { name: /自宅/ }), true);
  await expect(page.getByRole("listitem", { name: /自宅/ })).toContainText(
    "〒100-0001",
  );

  // 2つ目は、チェックが入っていない。
  await page.getByRole("link", { name: "お届け先を追加する" }).click();
  await expect(
    page.getByRole("checkbox", { name: "いつものお届け先にする" }),
  ).not.toBeChecked();
  await fillAddress(page, {
    recipientName: "実家",
    postalCode: "9000001",
    prefecture: "沖縄県",
    addressLine: "那覇市1-1",
    phone: "09012345678",
  });
  await page.getByRole("button", { name: "保存する" }).click();
  await expect(page.getByText("お届け先を保存しました。")).toBeVisible();
  await expectDefault(page.getByRole("listitem", { name: /実家/ }), false);

  // 更新する。
  await page
    .getByRole("listitem", { name: /実家/ })
    .getByRole("link", { name: "更新する" })
    .click();
  await page
    .getByRole("textbox", { name: "氏名", exact: true })
    .fill("実家(母)");
  await page.getByRole("button", { name: "更新する" }).click();
  await expect(page.getByText("お届け先を更新しました。")).toBeVisible();

  // いつもの送り先を替えると、一覧の先頭に来る。
  await page
    .getByRole("listitem", { name: /実家\(母\)/ })
    .getByRole("button", { name: "いつものお届け先にする" })
    .click();
  await expect(page.getByText("いつものお届け先にしました。")).toBeVisible();
  // 一覧はページの本文の中で数える。ページの下の枠のリンクも、一覧の項目である。
  const addresses = page.getByRole("main").getByRole("listitem");
  await expect(addresses.first()).toContainText("実家(母)");
  await expectDefault(addresses.first(), true);
  await expectDefault(page.getByRole("listitem", { name: /自宅/ }), false);

  // 消す。
  await page
    .getByRole("listitem", { name: /自宅/ })
    .getByRole("button", { name: "消す" })
    .click();
  await expect(page.getByText("お届け先を消しました。")).toBeVisible();
  await expect(addresses).toHaveCount(1);
});

test("入力に誤りがあると、項目ごとに示し、入れた値を残す", async ({ page }) => {
  const member = await createMember(createTestSupabase(), {
    email: uniqueEmail(),
    password,
  });

  await page.goto("/account/addresses/new");
  await page.getByLabel("メールアドレス").fill(member.email);
  await page.getByLabel("パスワード").fill(password);
  await page.getByRole("button", { name: "ログインする" }).click();
  await expect(page).toHaveURL(/\/account\/addresses\/new$/);

  await fillAddress(page, {
    recipientName: "自宅",
    postalCode: "12345",
    prefecture: "東京都",
    addressLine: "千代田区千代田1-1",
    phone: "1234",
  });
  // 選択肢とチェックは、画面を開いたときの値から変えておく。誤りのあとに初めの値へ戻ると分かるようにするため。
  const prefecture = page.getByRole("combobox", { name: "都道府県" });
  const makeDefault = page.getByRole("checkbox", {
    name: "いつものお届け先にする",
  });
  await makeDefault.uncheck();
  await page.getByRole("button", { name: "保存する" }).click();

  await expect(
    page.getByText("郵便番号は、7桁の数字で入れてください。"),
  ).toBeVisible();
  await expect(
    page.getByText("電話番号は、0で始まる10桁か11桁の数字で入れてください。"),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "氏名", exact: true }),
  ).toHaveValue("自宅");
  await expect(
    page.getByRole("textbox", { name: "郵便番号", exact: true }),
  ).toHaveValue("12345");
  // 何も入れないうちから、選んだ都道府県とチェックが残っている。
  await expect(prefecture).toHaveValue("13");
  await expect(makeDefault).not.toBeChecked();

  // 何も入れずに送り直しても、選んだ都道府県が送られる(都道府県の誤りにならない)。
  // 誤りの文は1回目から出ているため、送り直しの応答を待ってから確かめる。
  const resubmitted = page.waitForResponse(
    (response) => response.request().headers()["next-action"] !== undefined,
  );
  await page.getByRole("button", { name: "保存する" }).click();
  await resubmitted;
  await expect(
    page.getByText("郵便番号は、7桁の数字で入れてください。"),
  ).toBeVisible();
  await expect(page.getByText("都道府県を選んでください。")).toHaveCount(0);
  await expect(prefecture).toHaveValue("13");
  await expect(makeDefault).not.toBeChecked();

  // 帯に直す欄の名前を並べ、押すと、その欄に移る。直した欄は、送り直す前に消える。
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert.getByRole("link")).toHaveText(["郵便番号", "電話番号"]);
  await alert.getByRole("link", { name: "郵便番号" }).click();
  const postalCode = page.getByRole("textbox", {
    name: "郵便番号",
    exact: true,
  });
  await expect(postalCode).toBeFocused();
  await postalCode.fill("1000001");
  await expect(alert.getByRole("link")).toHaveText(["電話番号"]);
  await expect(
    page.getByText("郵便番号は、7桁の数字で入れてください。"),
  ).toHaveCount(0);
});
