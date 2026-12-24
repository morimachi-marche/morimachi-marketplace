import { describe, expect, it, vi } from "vitest";

import {
  createProducer,
  removeProducerRole,
  setProducerPage,
} from "../../../tests/support/producer-fixtures";
import {
  createTestAnonClient,
  createTestSupabase,
} from "../../../tests/support/supabase";
import {
  listPublicProducers,
  type PublicProducerListDeps,
} from "./public-list";

// 森びとの一覧の読み取り(Issue #440)。読み取りの引数と、返す値の形は、データベースを置き換えて確かめる。
// データベースが返す行(公開しているページだけ、日替わりの順)は、pgTAP のテスト
// (supabase/tests/database/producer_list_public.test.sql)で確かめている。ログインしていない人の立場で、実際に同じ結果になることは、
// ローカルの Supabase で確かめる。

const PRODUCER_ID = "30000000-0000-4000-8000-000000000001";

type Result = { data: unknown; error: unknown };

const row = {
  producer_id: PRODUCER_ID,
  display_name: "見本珈琲",
  offerings: "自家焙煎のコーヒー豆",
  introduction_head: "森町で焙煎しています。",
  profile_photo_path: `${PRODUCER_ID}/50000000-0000-4000-8000-000000000001.jpg`,
  total_count: 30,
};

function fakeClient(...results: Result[]) {
  const rpc = vi.fn(async () => results.shift() ?? { data: [], error: null });
  const deps = {
    createPublicClient: () => ({ rpc }),
  } as unknown as PublicProducerListDeps;
  return { deps, rpc };
}

describe("listPublicProducers", () => {
  it("読む件数と読み飛ばす件数を、データベースの関数に渡し、カードの項目と全体の人数を返す", async () => {
    const { deps, rpc } = fakeClient({ data: [row], error: null });

    expect(await listPublicProducers(deps, { limit: 24, offset: 24 })).toEqual({
      producers: [
        {
          producerId: PRODUCER_ID,
          displayName: "見本珈琲",
          offerings: "自家焙煎のコーヒー豆",
          introductionHead: "森町で焙煎しています。",
          profilePhotoPath: row.profile_photo_path,
        },
      ],
      total: 30,
    });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("producer_list_public", {
      p_limit: 24,
      p_offset: 24,
    });
  });

  it("読み飛ばす件数を渡さないときは、最初から読む。森びとがいないときは、0人と返す", async () => {
    const { deps, rpc } = fakeClient({ data: [], error: null });

    expect(await listPublicProducers(deps, { limit: 24 })).toEqual({
      producers: [],
      total: 0,
    });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("producer_list_public", {
      p_limit: 24,
      p_offset: 0,
    });
  });

  it("読み飛ばす件数が全体に届いたときは、最初の1件を読み直して、全体の人数を返す", async () => {
    const { deps, rpc } = fakeClient(
      { data: [], error: null },
      { data: [{ ...row, total_count: 3 }], error: null },
    );

    expect(await listPublicProducers(deps, { limit: 24, offset: 24 })).toEqual({
      producers: [],
      total: 3,
    });
    expect(rpc).toHaveBeenLastCalledWith("producer_list_public", {
      p_limit: 1,
      p_offset: 0,
    });
  });

  it("読む件数と読み飛ばす件数が範囲の外のときは、誤りにする", async () => {
    const { deps, rpc } = fakeClient();

    for (const limit of [0, 101, 1.5, Number.NaN]) {
      await expect(listPublicProducers(deps, { limit })).rejects.toThrow(
        "読む件数が正しくありません",
      );
    }
    for (const offset of [-1, 0.5]) {
      await expect(
        listPublicProducers(deps, { limit: 24, offset }),
      ).rejects.toThrow("読み飛ばす件数が正しくありません");
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("データベースの誤りは、そのまま投げる", async () => {
    const error = new Error("データベースにつなげません");
    await expect(
      listPublicProducers(fakeClient({ data: null, error }).deps, {
        limit: 24,
      }),
    ).rejects.toBe(error);
    await expect(
      listPublicProducers(
        fakeClient({ data: [], error: null }, { data: null, error }).deps,
        { limit: 24, offset: 24 },
      ),
    ).rejects.toBe(error);
  });
});

describe("ローカルの Supabase での、森びとの一覧", () => {
  const db = createTestSupabase();
  const deps: PublicProducerListDeps = {
    createPublicClient: () =>
      createTestAnonClient() as ReturnType<
        PublicProducerListDeps["createPublicClient"]
      >,
  };

  it("ログインしていない人は、ページを公開している森びとだけを読む。準備中のページと、役割が外れた森びとは読めない(FR-163、FR-294、FR-296)", async () => {
    const listed = await createProducer(db);
    await setProducerPage(listed.producerId, {
      displayName: "並ぶ店",
      offerings: "野菜",
      introduction: "一行目です。\n二行目です。",
    });
    const preparing = await createProducer(db);
    await setProducerPage(preparing.producerId, {
      displayName: "プロフィール画像のない店",
      hasProfilePhoto: false,
    });
    const removed = await createProducer(db);
    await setProducerPage(removed.producerId, { displayName: "外れる店" });
    await removeProducerRole(removed.producerId);

    const page = await listPublicProducers(deps, { limit: 100 });

    const ids = page.producers.map((producer) => producer.producerId);
    expect(ids).toContain(listed.producerId);
    expect(ids).not.toContain(preparing.producerId);
    expect(ids).not.toContain(removed.producerId);
    expect(page.total).toBe(page.producers.length);
    expect(
      page.producers.find(
        (producer) => producer.producerId === listed.producerId,
      ),
    ).toMatchObject({
      displayName: "並ぶ店",
      offerings: "野菜",
      introductionHead: "一行目です。 二行目です。",
      profilePhotoPath: expect.stringMatching(
        new RegExp(`^${listed.producerId}/[0-9a-f-]{36}\\.jpg$`),
      ),
    });
  });
});
