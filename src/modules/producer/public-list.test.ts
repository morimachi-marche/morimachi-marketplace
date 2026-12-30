import { describe, expect, it, vi } from "vitest";

import {
  addProducerPageArticles,
  createProducer,
  removeProducerRole,
  setProducerPage,
} from "../../../tests/support/producer-fixtures";
import {
  createTestAnonClient,
  createTestSupabase,
} from "../../../tests/support/supabase";
import {
  listNewestPublicProducers,
  listPublicProducers,
  type PublicProducerListDeps,
  searchPublicProducers,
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

describe("listNewestPublicProducers(Issue #434)", () => {
  it("読む件数を、新しい順の関数に渡し、返った順に、カードの項目を返す", async () => {
    const second = { ...row, producer_id: `${PRODUCER_ID.slice(0, -1)}2` };
    const { deps, rpc } = fakeClient({ data: [second, row], error: null });

    const producers = await listNewestPublicProducers(deps, 4);

    expect(producers.map((producer) => producer.producerId)).toEqual([
      second.producer_id,
      PRODUCER_ID,
    ]);
    expect(producers[1]).toEqual({
      producerId: PRODUCER_ID,
      displayName: "見本珈琲",
      offerings: "自家焙煎のコーヒー豆",
      introductionHead: "森町で焙煎しています。",
      profilePhotoPath: row.profile_photo_path,
    });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("producer_list_public_newest", {
      p_limit: 4,
    });
  });

  it("読む件数が範囲の外のときと、データベースの誤りは、投げる", async () => {
    const { deps, rpc } = fakeClient();
    await expect(listNewestPublicProducers(deps, 0)).rejects.toThrow(
      "読む件数が正しくありません",
    );
    expect(rpc).not.toHaveBeenCalled();
    const error = new Error("データベースにつなげません");
    await expect(
      listNewestPublicProducers(fakeClient({ data: null, error }).deps, 4),
    ).rejects.toBe(error);
  });
});

describe("searchPublicProducers(FR-297)", () => {
  it("検索の言葉と、読む件数を、検索の関数に渡し、一覧と同じ形で返す", async () => {
    const { deps, rpc } = fakeClient({ data: [row], error: null });

    expect(
      await searchPublicProducers(deps, {
        keyword: "コーヒー 焙煎",
        limit: 24,
        offset: 24,
      }),
    ).toEqual({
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
    expect(rpc).toHaveBeenCalledWith("producer_search_public", {
      p_keyword: "コーヒー 焙煎",
      p_limit: 24,
      p_offset: 24,
    });
  });

  it("見つからないときは、0人と返す。読み飛ばす件数を渡さないときは、最初から読む", async () => {
    const { deps, rpc } = fakeClient({ data: [], error: null });

    expect(
      await searchPublicProducers(deps, { keyword: "そば", limit: 24 }),
    ).toEqual({ producers: [], total: 0 });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("producer_search_public", {
      p_keyword: "そば",
      p_limit: 24,
      p_offset: 0,
    });
  });

  it("読み飛ばす件数が全体に届いたときは、同じ言葉で最初の1件を読み直して、全体の人数を返す", async () => {
    const { deps, rpc } = fakeClient(
      { data: [], error: null },
      { data: [{ ...row, total_count: 3 }], error: null },
    );

    expect(
      await searchPublicProducers(deps, {
        keyword: "コーヒー",
        limit: 24,
        offset: 24,
      }),
    ).toEqual({ producers: [], total: 3 });
    expect(rpc).toHaveBeenLastCalledWith("producer_search_public", {
      p_keyword: "コーヒー",
      p_limit: 1,
      p_offset: 0,
    });
  });

  it("読む件数と読み飛ばす件数が範囲の外のときは、誤りにする", async () => {
    const { deps, rpc } = fakeClient();

    for (const limit of [0, 101, 1.5, Number.NaN]) {
      await expect(
        searchPublicProducers(deps, { keyword: "コーヒー", limit }),
      ).rejects.toThrow("読む件数が正しくありません");
    }
    for (const offset of [-1, 0.5]) {
      await expect(
        searchPublicProducers(deps, { keyword: "コーヒー", limit: 24, offset }),
      ).rejects.toThrow("読み飛ばす件数が正しくありません");
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("データベースの誤りは、そのまま投げる", async () => {
    const error = new Error("データベースにつなげません");
    await expect(
      searchPublicProducers(fakeClient({ data: null, error }).deps, {
        keyword: "コーヒー",
        limit: 24,
      }),
    ).rejects.toBe(error);
    await expect(
      searchPublicProducers(
        fakeClient({ data: [], error: null }, { data: null, error }).deps,
        { keyword: "コーヒー", limit: 24, offset: 24 },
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

  it("ログインしていない人は、森びとの一覧に出ている森びとだけを、表示名、売っているもの、紹介文、記事の言葉で検索できる(FR-297)", async () => {
    // ほかのテストの森びとと重ならない言葉にする。
    const word = `さがす${Date.now().toString(36)}`;
    const byName = await createProducer(db);
    await setProducerPage(byName.producerId, { displayName: `${word}商店` });
    const byOfferings = await createProducer(db);
    await setProducerPage(byOfferings.producerId, {
      displayName: "売っているもので見つかる店",
      offerings: `${word}の豆`,
    });
    const byIntroduction = await createProducer(db);
    await setProducerPage(byIntroduction.producerId, {
      displayName: "紹介文で見つかる店",
      introduction: `一行目です。\n${word}を作っています。`,
    });
    const byArticle = await createProducer(db);
    await setProducerPage(byArticle.producerId, {
      displayName: "記事で見つかる店",
    });
    await addProducerPageArticles(byArticle.producerId, [
      { heading: "朝の仕込み", body: `${word}の話です。` },
    ]);
    const unrelated = await createProducer(db);
    await setProducerPage(unrelated.producerId, {
      displayName: "言葉のない店",
    });
    const preparing = await createProducer(db);
    await setProducerPage(preparing.producerId, {
      displayName: `${word}の準備中の店`,
      hasProfilePhoto: false,
    });
    await addProducerPageArticles(preparing.producerId, [
      { heading: `${word}の記事`, body: `${word}の本文です。` },
    ]);

    const found = await searchPublicProducers(deps, {
      keyword: word,
      limit: 100,
    });
    expect(
      found.producers.map((producer) => producer.producerId).sort(),
    ).toEqual(
      [
        byName.producerId,
        byOfferings.producerId,
        byIntroduction.producerId,
        byArticle.producerId,
      ].sort(),
    );
    expect(found.total).toBe(4);

    // 2つの言葉は、両方を含む森びとだけ(表示名と記事に分かれていてもよい)。
    expect(
      (
        await searchPublicProducers(deps, {
          keyword: `記事で見つかる ${word}`,
          limit: 100,
        })
      ).producers.map((producer) => producer.producerId),
    ).toEqual([byArticle.producerId]);
    // 受け付けない言葉(空、51文字、6つの言葉)には、何も返さない(すべての森びとを返さない)。
    for (const keyword of ["", " ", "あ".repeat(51), "a b c d e f"]) {
      expect(
        await searchPublicProducers(deps, { keyword, limit: 100 }),
      ).toEqual({ producers: [], total: 0 });
    }
    // 並ぶ順は、森びとの一覧と同じ(その日の、日替わりの順)。
    const listed = (await listPublicProducers(deps, { limit: 100 })).producers
      .map((producer) => producer.producerId)
      .filter((id) =>
        found.producers.some((producer) => producer.producerId === id),
      );
    expect(found.producers.map((producer) => producer.producerId)).toEqual(
      listed,
    );
  });
});
