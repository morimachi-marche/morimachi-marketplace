import { expect, type Locator, type Page } from "@playwright/test";

// E2E テストで、並べ替えを、キーボードで行う手順(並べ替えの一覧 src/components/sortable-list.tsx と、商品の写真の欄)。
// つまみ(写真の欄では写真)に移り、スペースキーで持ち、矢印キーで動かし、スペースキーで置く。
// 持ったことと、動かした先は、並べ替えの部品が読み上げの知らせに書く文(「…を動かしています。3件のうち2番目です。」)で分かる。
// それを待ってから、次のキーを押す(待たずに押すと、部品がキーを受け取る用意を終える前に、次のキーが届き、動かない)。
// steps には、件数と位置まで入れた文を渡す(位置のない文は、動かす前の知らせにも合ってしまう)。
// 置いたあとと、やめたあとは、知らせが別の文に変わるため、前に動かしたときの文と、取り違えない。

// 並べ替えの部品の、読み上げの知らせ。
function liveRegion(page: Page): Locator {
  return page.locator('[id^="DndLiveRegion"]');
}

// handle を持ち、key を、steps の数だけ押す。steps は、1回押すたびに、知らせに出る文(「3件のうち2番目です。」など)。
// 置かずに返す(置くときは dropWithKeyboard、やめるときは Escape を押す)。
export async function liftAndMoveWithKeyboard(
  page: Page,
  handle: Locator,
  key: "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight",
  steps: string[],
): Promise<void> {
  await handle.focus();
  await page.keyboard.press("Space");
  await expect(handle).toHaveAttribute("aria-pressed", "true");
  await expect(
    liveRegion(page).filter({ hasText: "動かしています。" }),
  ).toHaveCount(1);
  for (const step of steps) {
    // 持った直後は、部品が、並びの位置を測り終えておらず、矢印キーを押しても動かないことがある。知らせが変わらなければ、押し直す
    // (キーが効いていれば、知らせは、すぐに変わる。人の操作の速さでは、起きない)。
    await expect(async () => {
      await page.keyboard.press(key);
      await expect(liveRegion(page).filter({ hasText: step })).toHaveCount(1, {
        timeout: 1_000,
      });
    }).toPass();
  }
}

export async function dropWithKeyboard(page: Page): Promise<void> {
  await page.keyboard.press("Space");
}

// 並べ替えの部品が、読み上げの知らせに書いた文を確かめる(持ったあとに Esc キーでやめたときの文など)。
export async function expectSortAnnouncement(
  page: Page,
  text: string,
): Promise<void> {
  await expect(liveRegion(page).filter({ hasText: text })).toHaveCount(1);
}
