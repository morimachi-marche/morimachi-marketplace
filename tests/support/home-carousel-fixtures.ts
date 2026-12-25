import { randomInt, randomUUID } from "node:crypto";

import { openTestDatabase } from "./supabase";

// トップページのカルーセル(Issue #448)のテストの記録を作る道具。記録は、テストごとに、コードで作る(基本設計書の TST-023)。
// 書き込みの関数は、ログインを終えた管理者のセッションが要るため、ここでは、関数が書くのと同じ行を、データベースに直接入れる。
// 関数そのもの(管理者だけが書けること、上限、並ぶ順、画像がファイルの保存にあることの確かめ)は、pgTAP のテスト
// (supabase/tests/database/home_carousel.test.sql)で確かめる。
// 並ぶ順(sort_order)は、全体で重ならない値にする決まりがある。ほかのテストの画像と重ならないよう、渡さないときは、
// 大きな範囲から無作為に選ぶ。画像の場所は、渡さないときは、ファイルのない、新しい名前にする。
export async function createHomeCarouselSlide(options: {
  heading: string;
  note?: string;
  linkPath?: string;
  photoPath?: string;
  sortOrder?: number;
}): Promise<{ slideId: string; photoPath: string }> {
  const photoPath = options.photoPath ?? `${randomUUID()}.jpg`;
  const sql = openTestDatabase();
  try {
    const [slide] = await sql<{ id: string }[]>`
      insert into public.home_carousel_slides (photo_path, heading, note, link_path, sort_order)
      values (
        ${photoPath},
        ${options.heading},
        ${options.note ?? ""},
        ${options.linkPath ?? "/products"},
        ${options.sortOrder ?? randomInt(1_000, 1_000_000_000)}
      )
      returning id
    `;
    return { slideId: slide.id, photoPath };
  } finally {
    await sql.end();
  }
}

// カルーセルの画像を、すべて消す。カルーセルは、サイトに1つの並びで、枚数の上限(8枚)があるため、
// 画面から登録するテスト(ほかのテストのあとに、順に動かすテスト)が、始める前に呼ぶ。
export async function deleteAllHomeCarouselSlides(): Promise<void> {
  const sql = openTestDatabase();
  try {
    await sql`delete from public.home_carousel_slides where true`;
  } finally {
    await sql.end();
  }
}
