import { describe, expect, it, vi } from "vitest";

import {
  createProducerPhotoUpload,
  deleteUnusedProducerPhotos,
  HIDDEN_PHOTOS_BATCH_SIZE,
  HIDDEN_PHOTOS_MAX_BATCHES,
  producerPhotoUrl,
  replaceHiddenPagePhotos,
} from "./page-photos";

// 生産者のページの画像のファイル(Issue #365)。置き場所が、商品の写真と分かれていることを確かめる。
// 送る場所の決め方と、消す処理の進め方は、商品の写真のテスト(src/modules/product/photos.test.ts)で確かめている共通の処理である。

const PRODUCER_ID = "30000000-0000-4000-8000-000000000001";

describe("生産者のページの画像のファイル", () => {
  it("その人のログインの状態で、producer-photos の自分の id の下に送る URL を出す", async () => {
    const from = vi.fn(() => ({
      createSignedUploadUrl: async () => ({
        data: { signedUrl: "https://example.com/upload" },
        error: null,
      }),
    }));
    const createUserClient = vi.fn(() => ({ storage: { from } }));
    const upload = await createProducerPhotoUpload(
      { createUserClient } as unknown as Parameters<
        typeof createProducerPhotoUpload
      >[0],
      { accessToken: "access-token", producerId: PRODUCER_ID },
    );
    expect(createUserClient).toHaveBeenCalledWith("access-token");
    expect(from).toHaveBeenCalledWith("producer-photos");
    expect(upload.path).toMatch(
      new RegExp(`^${PRODUCER_ID}/[0-9a-f-]{36}\\.jpg$`),
    );
  });

  it("公開の置き場所の URL を返す", () => {
    expect(
      producerPhotoUrl("https://ref.supabase.co", `${PRODUCER_ID}/a.jpg`),
    ).toBe(
      `https://ref.supabase.co/storage/v1/object/public/producer-photos/${PRODUCER_ID}/a.jpg`,
    );
  });

  it("使われていない画像を、producer-photos から消す(OPS-043)", async () => {
    const remove = vi.fn(async (paths: string[]) => ({
      data: paths,
      error: null,
    }));
    const from = vi.fn(() => ({ remove }));
    const rpc = vi.fn(async () => ({ data: ["a.jpg"], error: null }));
    const db = { rpc, storage: { from } } as unknown as Parameters<
      typeof deleteUnusedProducerPhotos
    >[0]["db"];
    expect(await deleteUnusedProducerPhotos({ db })).toEqual({
      deleted: 1,
      failed: 0,
    });
    expect(rpc).toHaveBeenCalledWith("producer_list_unused_photos", {
      p_limit: 100,
    });
    expect(from).toHaveBeenCalledWith("producer-photos");
    expect(remove).toHaveBeenCalledWith(["a.jpg"]);
  });

  it("一覧を読めないときは、エラーにする", async () => {
    const error = new Error("db");
    const db = {
      rpc: async () => ({ data: null, error }),
      storage: {},
    } as unknown as Parameters<typeof deleteUnusedProducerPhotos>[0]["db"];
    await expect(deleteUnusedProducerPhotos({ db })).rejects.toBe(error);
  });
});

// 管理者が公開停止にしたページの画像の置き換え(FR-301、TRN-065、OPS-051)。データベースとファイルの保存を置き換えて、
// コピー、書き換え、削除の順と、途中で失敗したときの扱いを確かめる。本物のファイルの保存で、前の URL が読めなくなることは、
// src/modules/producer/page-photos.serial.test.ts で確かめる。選ぶ画像と、書き換えの決まりは、pgTAP のテスト
// (supabase/tests/database/producer_page_hides.test.sql)で確かめる。
describe("replaceHiddenPagePhotos", () => {
  const OLD = `${PRODUCER_ID}/old.jpg`;

  type Options = {
    // 置き換える画像を返す関数が、呼ばれるたびに返す並び。
    lists: { producer_id: string; path: string }[][];
    copyError?: unknown;
    outcome?: string;
    replaceError?: { message: string } | null;
    removeOld?: { data: string[] | null; error: unknown };
  };

  function setup(options: Options) {
    const calls: string[] = [];
    const lists = [...options.lists];
    const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
      if (name === "producer_list_hidden_page_photos") {
        calls.push("list");
        return { data: lists.shift() ?? [], error: null };
      }
      calls.push(
        `replace ${String(args.p_old_path)} -> ${String(args.p_new_path)}`,
      );
      return {
        data: options.replaceError ? null : (options.outcome ?? "replaced"),
        error: options.replaceError ?? null,
      };
    });
    const copy = vi.fn(async (from: string, to: string) => {
      calls.push(`copy ${from} -> ${to}`);
      return options.copyError
        ? { data: null, error: options.copyError }
        : { data: { path: to }, error: null };
    });
    const remove = vi.fn(async (paths: string[]) => {
      calls.push(`remove ${paths.join(",")}`);
      return paths[0] === OLD && options.removeOld
        ? options.removeOld
        : { data: paths, error: null };
    });
    const from = vi.fn(() => ({ copy, remove }));
    let next = 0;
    const deps = {
      db: { rpc, storage: { from } },
      newId: () => `new-${(next += 1)}`,
    } as unknown as Parameters<typeof replaceHiddenPagePhotos>[0];
    return { deps, calls, rpc, from };
  }

  const NEW = `${PRODUCER_ID}/new-1.jpg`;

  it("新しい名前にコピーし、場所を書き換えてから、前のファイルを消す(この順で行う)", async () => {
    const { deps, calls, rpc, from } = setup({
      lists: [[{ producer_id: PRODUCER_ID, path: OLD }]],
    });

    expect(await replaceHiddenPagePhotos(deps, PRODUCER_ID)).toEqual({
      replaced: 1,
      failed: 0,
    });
    expect(from).toHaveBeenCalledWith("producer-photos");
    expect(calls).toEqual([
      "list",
      `copy ${OLD} -> ${NEW}`,
      `replace ${OLD} -> ${NEW}`,
      `remove ${OLD}`,
    ]);
    expect(rpc).toHaveBeenCalledWith("producer_list_hidden_page_photos", {
      p_limit: HIDDEN_PHOTOS_BATCH_SIZE,
      p_producer_id: PRODUCER_ID,
    });
    expect(rpc).toHaveBeenCalledWith("producer_replace_hidden_page_photo", {
      p_producer_id: PRODUCER_ID,
      p_old_path: OLD,
      p_new_path: NEW,
    });
  });

  it("生産者を渡さないときは、すべての生産者の残りを選ぶ(5分ごとの処理)", async () => {
    const { deps, rpc } = setup({ lists: [[]] });

    expect(await replaceHiddenPagePhotos(deps)).toEqual({
      replaced: 0,
      failed: 0,
    });
    expect(rpc).toHaveBeenCalledWith("producer_list_hidden_page_photos", {
      p_limit: HIDDEN_PHOTOS_BATCH_SIZE,
    });
  });

  it("コピーできなかった画像は、場所を書き換えず、前のファイルも消さない(画像を失わない)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { deps, calls } = setup({
      lists: [[{ producer_id: PRODUCER_ID, path: OLD }]],
      copyError: new Error("接続できない"),
    });

    expect(await replaceHiddenPagePhotos(deps)).toEqual({
      replaced: 0,
      failed: 1,
    });
    expect(calls).toEqual(["list", `copy ${OLD} -> ${NEW}`]);
    vi.restoreAllMocks();
  });

  it.each(["not_hidden", "not_used"])(
    "置き換える必要がなくなっていたとき(%s)は、コピーしたファイルを消し、前のファイルは消さず、失敗に数えない",
    async (outcome) => {
      const { deps, calls } = setup({
        lists: [[{ producer_id: PRODUCER_ID, path: OLD }]],
        outcome,
      });

      expect(await replaceHiddenPagePhotos(deps)).toEqual({
        replaced: 0,
        failed: 0,
      });
      expect(calls.slice(2)).toEqual([
        `replace ${OLD} -> ${NEW}`,
        `remove ${NEW}`,
      ]);
    },
  );

  it.each([
    ["new_photo_missing", null],
    ["invalid", null],
    [undefined, { message: "接続できない" }],
  ])(
    "場所を書き換えられなかったとき(%s)は、コピーしたファイルを消し、前のファイルは消さず、失敗に数える",
    async (outcome, replaceError) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const { deps, calls } = setup({
        lists: [[{ producer_id: PRODUCER_ID, path: OLD }]],
        outcome,
        replaceError,
      });

      expect(await replaceHiddenPagePhotos(deps)).toEqual({
        replaced: 0,
        failed: 1,
      });
      expect(calls.at(-1)).toBe(`remove ${NEW}`);
      expect(calls).not.toContain(`remove ${OLD}`);
      vi.restoreAllMocks();
    },
  );

  it.each([
    { data: null, error: new Error("接続できない") },
    { data: [], error: null },
  ])(
    "前のファイルを消せなかったときは、失敗に数える(前の URL で、まだ読めるため)",
    async (removeOld) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const { deps } = setup({
        lists: [[{ producer_id: PRODUCER_ID, path: OLD }]],
        removeOld,
      });

      expect(await replaceHiddenPagePhotos(deps)).toEqual({
        replaced: 0,
        failed: 1,
      });
      vi.restoreAllMocks();
    },
  );

  it("1つが失敗しても、残りの画像は置き換える", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const other = `${PRODUCER_ID}/other.jpg`;
    const { deps, calls } = setup({
      lists: [
        [
          { producer_id: PRODUCER_ID, path: OLD },
          { producer_id: PRODUCER_ID, path: other },
        ],
      ],
      removeOld: { data: [], error: null },
    });

    expect(await replaceHiddenPagePhotos(deps)).toEqual({
      replaced: 1,
      failed: 1,
    });
    expect(calls).toContain(`remove ${other}`);
    vi.restoreAllMocks();
  });

  it("上限の数まで返ったときは、次の分を選び、上限の回数で止める(OPS-031)", async () => {
    const full = (batch: number) =>
      Array.from({ length: HIDDEN_PHOTOS_BATCH_SIZE }, (_, index) => ({
        producer_id: PRODUCER_ID,
        path: `${PRODUCER_ID}/${batch}-${index}.jpg`,
      }));
    const { deps, calls } = setup({
      lists: Array.from({ length: HIDDEN_PHOTOS_MAX_BATCHES + 1 }, (_, batch) =>
        full(batch),
      ),
    });

    expect(await replaceHiddenPagePhotos(deps)).toEqual({
      replaced: HIDDEN_PHOTOS_BATCH_SIZE * HIDDEN_PHOTOS_MAX_BATCHES,
      failed: 0,
    });
    expect(calls.filter((call) => call === "list")).toHaveLength(
      HIDDEN_PHOTOS_MAX_BATCHES,
    );
  });

  it("1つも進まなかった回のあとは、同じ画像を選び続けないよう、止める", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const full = Array.from(
      { length: HIDDEN_PHOTOS_BATCH_SIZE },
      (_, index) => ({
        producer_id: PRODUCER_ID,
        path: `${PRODUCER_ID}/${index}.jpg`,
      }),
    );
    const { deps, calls } = setup({
      lists: [full, full],
      copyError: new Error("接続できない"),
    });

    expect(await replaceHiddenPagePhotos(deps)).toEqual({
      replaced: 0,
      failed: HIDDEN_PHOTOS_BATCH_SIZE,
    });
    expect(calls.filter((call) => call === "list")).toHaveLength(1);
    vi.restoreAllMocks();
  });

  it("置き換える画像を選べなかったときは、誤りを投げる", async () => {
    const error = new Error("データベースに接続できない");
    const deps = {
      db: {
        rpc: async () => ({ data: null, error }),
        storage: { from: () => ({}) },
      },
      newId: () => "x",
    } as unknown as Parameters<typeof replaceHiddenPagePhotos>[0];

    await expect(replaceHiddenPagePhotos(deps)).rejects.toBe(error);
  });
});
