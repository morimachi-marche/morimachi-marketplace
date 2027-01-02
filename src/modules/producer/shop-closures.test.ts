import { describe, expect, it, vi } from "vitest";

import { getShopClosures, saveShopClosures } from "./shop-closures";

// 店の休み(Issue #509。FR-367、FR-368)。データベースを置き換えて、入力の確かめと、呼び出し方を確かめる。行ごとの決まりと、
// 保存の関数の確かめは、pgTAP のテスト(supabase/tests/database/producer_shop_closures.test.sql)で行う。

const PRODUCER_ID = "30000000-0000-4000-8000-000000000001";
const ACCESS_TOKEN = "access-token";
// 日本では、2027年1月2日の0時。
const now = () => new Date("2027-01-01T15:00:00Z");

type Result = { data: unknown; error: unknown };

function readDeps(profile: Result, dates: Result) {
  const gte = vi.fn();
  const from = vi.fn((table: string) => {
    const query = {
      select: () => query,
      eq: () => query,
      gte: (...args: unknown[]) => {
        gte(...args);
        return query;
      },
      order: async () => dates,
      maybeSingle: async () => profile,
    };
    void table;
    return query;
  });
  const deps = {
    createPublicClient: () => ({ from }),
    now,
  } as unknown as Parameters<typeof getShopClosures>[0];
  return { deps, from, gte };
}

function saveDeps(result: Result) {
  const rpc = vi.fn(async () => result);
  const createUserClient = vi.fn(() => ({ rpc }));
  const deps = { createUserClient, now } as unknown as Parameters<
    typeof saveShopClosures
  >[0];
  return { deps, rpc, createUserClient };
}

describe("getShopClosures", () => {
  it("定休日と、日本の今日からあとの臨時の休みを返す", async () => {
    const fake = readDeps(
      { data: { closed_weekdays: [0, 3] }, error: null },
      { data: [{ closed_on: "2027-01-09" }], error: null },
    );
    expect(await getShopClosures(fake.deps, PRODUCER_ID)).toEqual({
      closedWeekdays: [0, 3],
      closedDates: ["2027-01-09"],
    });
    expect(fake.gte).toHaveBeenCalledWith("closed_on", "2027-01-02");
  });

  it("読めない森びと(役割が外れた、記録にない)では、休みがないと返す", async () => {
    const fake = readDeps(
      { data: null, error: null },
      { data: [], error: null },
    );
    expect(await getShopClosures(fake.deps, PRODUCER_ID)).toEqual({
      closedWeekdays: [],
      closedDates: [],
    });
  });

  it("id の形でない値では、データベースを読まない", async () => {
    const fake = readDeps(
      { data: null, error: null },
      { data: [], error: null },
    );
    await getShopClosures(fake.deps, "x");
    expect(fake.from).not.toHaveBeenCalled();
  });

  it("どちらかの読み取りに失敗したときは、誤りにする", async () => {
    const error = new Error("読めない");
    const ok = { data: [], error: null };
    await expect(
      getShopClosures(readDeps({ data: null, error }, ok).deps, PRODUCER_ID),
    ).rejects.toBe(error);
    await expect(
      getShopClosures(
        readDeps({ data: null, error: null }, { data: null, error }).deps,
        PRODUCER_ID,
      ),
    ).rejects.toBe(error);
  });
});

describe("saveShopClosures", () => {
  it("その人のログインの状態で、選ばれた曜日と日をまとめて保存する", async () => {
    const fake = saveDeps({ data: "saved", error: null });
    expect(
      await saveShopClosures(fake.deps, ACCESS_TOKEN, {
        weekdays: ["0", "3"],
        dates: ["2027-01-09", "2028-01-02"],
      }),
    ).toBe("saved");
    expect(fake.createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(fake.rpc).toHaveBeenCalledWith("producer_save_shop_closures", {
      p_weekdays: [0, 3],
      p_dates: ["2027-01-09", "2028-01-02"],
    });
  });

  it.each([
    ["曜日の番号でない値", { weekdays: ["7"], dates: [] }],
    ["空の曜日", { weekdays: [""], dates: [] }],
    ["日付でない値", { weekdays: [], dates: ["2027-02-30"] }],
    ["1年後より先の日", { weekdays: [], dates: ["2028-01-03"] }],
  ])("%sは、データベースを呼ばずに断る", async (_name, input) => {
    const fake = saveDeps({ data: "saved", error: null });
    expect(await saveShopClosures(fake.deps, ACCESS_TOKEN, input)).toBe(
      "invalid",
    );
    expect(fake.rpc).not.toHaveBeenCalled();
  });

  it("データベースの関数の結果を、そのまま返す", async () => {
    const fake = saveDeps({ data: "not_producer", error: null });
    expect(
      await saveShopClosures(fake.deps, ACCESS_TOKEN, {
        weekdays: [],
        dates: [],
      }),
    ).toBe("not_producer");
  });

  it("失敗したときと、分からない結果のときは、誤りにする", async () => {
    const error = new Error("書けない");
    const empty = { weekdays: [], dates: [] };
    await expect(
      saveShopClosures(
        saveDeps({ data: null, error }).deps,
        ACCESS_TOKEN,
        empty,
      ),
    ).rejects.toBe(error);
    await expect(
      saveShopClosures(
        saveDeps({ data: "?", error: null }).deps,
        ACCESS_TOKEN,
        empty,
      ),
    ).rejects.toThrow("正しくありません");
  });
});
