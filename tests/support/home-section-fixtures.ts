import { randomInt } from "node:crypto";

import { openTestDatabase } from "./supabase";

// トップページのセクション(Issue #436)のテストの記録を作る道具。記録は、テストごとに、コードで作る(基本設計書の TST-023)。
// セクションの書き込みの関数は、ログインを終えた管理者のセッションが要るため、ここでは、関数が書くのと同じ行を、データベースに直接入れる。
// 関数そのもの(管理者だけが書けること、上限、並ぶ順)は、pgTAP のテスト(supabase/tests/database/home_sections.test.sql)で確かめる。
// 並ぶ順(sort_order)は、セクションの全体で重ならない値にする決まりがある。ほかのテストのセクションと重ならないよう、
// 渡さないときは、大きな範囲から無作為に選ぶ。同じテストの中で順を決めたいときは、sortOrder を渡す。
// targetIds は、並べる順に渡す(種類が product のときは商品の id、producer のときは森びとの id)。
export async function createHomeSection(options: {
  kind: "product" | "producer";
  heading: string;
  note?: string;
  sortOrder?: number;
  targetIds?: string[];
}): Promise<string> {
  const sql = openTestDatabase();
  try {
    const [section] = await sql<{ id: string }[]>`
      insert into public.home_sections (kind, heading, note, sort_order)
      values (
        ${options.kind},
        ${options.heading},
        ${options.note ?? ""},
        ${options.sortOrder ?? randomInt(1_000, 1_000_000_000)}
      )
      returning id
    `;
    for (const [index, targetId] of (options.targetIds ?? []).entries()) {
      await sql`
        insert into public.home_section_items (section_id, kind, product_id, producer_id, sort_order)
        values (
          ${section.id},
          ${options.kind},
          ${options.kind === "product" ? targetId : null},
          ${options.kind === "producer" ? targetId : null},
          ${index + 1}
        )
      `;
    }
    return section.id;
  } finally {
    await sql.end();
  }
}
