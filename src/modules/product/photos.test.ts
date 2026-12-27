import { describe, expect, it, vi } from "vitest";

import { PHOTO_MAX_BYTES } from "@/lib/photo-limits";
import {
  UNUSED_PHOTOS_BATCH_SIZE,
  UNUSED_PHOTOS_MAX_BATCHES,
} from "@/lib/photo-storage";

import { PRODUCT_PHOTO_BUCKET } from "./photo-limits";
import {
  createProductPhotoUpload,
  deleteUnusedProductPhotos,
  HIDDEN_PHOTOS_BATCH_SIZE,
  HIDDEN_PHOTOS_MAX_BATCHES,
  productPhotoUrl,
  replaceHiddenProductPhotos,
} from "./photos";

// 商品の写真のファイル(Issue #413)。ファイルの保存を置き換えて、送る場所の決め方と、消す処理の進め方を確かめる。
// 実際のファイルの保存で送り、消せることは、photos.serial.test.ts と E2E テスト(tests/e2e/producer-products.spec.ts)で確かめる。

const PRODUCER_ID = "30000000-0000-4000-8000-000000000001";
const OWNER = { accessToken: "access-token", producerId: PRODUCER_ID };

function names(count: number, prefix = "a"): string[] {
  return Array.from({ length: count }, (_, i) => `${prefix}${i}.jpg`);
}

describe("createProductPhotoUpload", () => {
  function fakeUserClient(result: unknown) {
    const createSignedUploadUrl = vi.fn(async (path: string) => {
      void path;
      return result;
    });
    const from = vi.fn(() => ({ createSignedUploadUrl }));
    const createUserClient = vi.fn(() => ({ storage: { from } }));
    return {
      deps: { createUserClient } as unknown as Parameters<
        typeof createProductPhotoUpload
      >[0],
      createUserClient,
      from,
      createSignedUploadUrl,
    };
  }

  it("その人のログインの状態で、森びとの id の下の、毎回違う場所に送る URL を出す", async () => {
    const fake = fakeUserClient({
      data: { signedUrl: "https://example.com/upload" },
      error: null,
    });
    const first = await createProductPhotoUpload(fake.deps, OWNER);
    const second = await createProductPhotoUpload(fake.deps, OWNER);
    expect(fake.createUserClient).toHaveBeenCalledWith("access-token");
    expect(fake.from).toHaveBeenCalledWith(PRODUCT_PHOTO_BUCKET);
    expect(first.uploadUrl).toBe("https://example.com/upload");
    expect(first.path).toMatch(
      new RegExp(`^${PRODUCER_ID}/[0-9a-f-]{36}\\.jpg$`),
    );
    expect(first.path).not.toBe(second.path);
    expect(fake.createSignedUploadUrl).toHaveBeenNthCalledWith(1, first.path);
  });

  it("URL を出せないときは、エラーにする", async () => {
    const error = new Error("new row violates row-level security policy");
    const fake = fakeUserClient({ data: null, error });
    await expect(createProductPhotoUpload(fake.deps, OWNER)).rejects.toBe(
      error,
    );
  });
});

describe("productPhotoUrl", () => {
  it("公開の置き場所の URL を返す", () => {
    expect(
      productPhotoUrl("https://ref.supabase.co", `${PRODUCER_ID}/a.jpg`),
    ).toBe(
      `https://ref.supabase.co/storage/v1/object/public/product-photos/${PRODUCER_ID}/a.jpg`,
    );
  });
});

describe("写真の決まり", () => {
  it("1枚の上限は、10MB である", () => {
    expect(PHOTO_MAX_BYTES).toBe(10_485_760);
  });
});

describe("deleteUnusedProductPhotos", () => {
  function fakeDb(
    batches: string[][],
    remove: (paths: string[]) => unknown = (paths) => ({
      data: paths.map((name) => ({ name })),
      error: null,
    }),
  ) {
    const queue = [...batches];
    const rpc = vi.fn(async () => ({ data: queue.shift() ?? [], error: null }));
    const removeMock = vi.fn(async (paths: string[]) => remove(paths));
    const from = vi.fn(() => ({ remove: removeMock }));
    return {
      deps: { db: { rpc, storage: { from } } } as unknown as Parameters<
        typeof deleteUnusedProductPhotos
      >[0],
      rpc,
      from,
      remove: removeMock,
    };
  }

  it("使われていない写真がないときは、何も消さない", async () => {
    const fake = fakeDb([[]]);
    expect(await deleteUnusedProductPhotos(fake.deps)).toEqual({
      deleted: 0,
      failed: 0,
    });
    expect(fake.remove).not.toHaveBeenCalled();
  });

  it("1回分より多いときは、続けて消す", async () => {
    const first = names(UNUSED_PHOTOS_BATCH_SIZE);
    const second = names(3, "b");
    const fake = fakeDb([first, second]);
    expect(await deleteUnusedProductPhotos(fake.deps)).toEqual({
      deleted: UNUSED_PHOTOS_BATCH_SIZE + 3,
      failed: 0,
    });
    expect(fake.rpc).toHaveBeenCalledWith("product_list_unused_photos", {
      p_limit: UNUSED_PHOTOS_BATCH_SIZE,
    });
    expect(fake.from).toHaveBeenCalledWith(PRODUCT_PHOTO_BUCKET);
    expect(fake.remove).toHaveBeenNthCalledWith(1, first);
    expect(fake.remove).toHaveBeenNthCalledWith(2, second);
    expect(fake.rpc).toHaveBeenCalledTimes(2);
  });

  it("消せなかった写真があるときは、数えて止める", async () => {
    const fake = fakeDb(
      [names(UNUSED_PHOTOS_BATCH_SIZE), names(1)],
      (paths) => ({
        data: paths.slice(1).map((name) => ({ name })),
        error: null,
      }),
    );
    expect(await deleteUnusedProductPhotos(fake.deps)).toEqual({
      deleted: UNUSED_PHOTOS_BATCH_SIZE - 1,
      failed: 1,
    });
    expect(fake.remove).toHaveBeenCalledTimes(1);
  });

  it("上限の回数で止まり、残りは次の日に回す", async () => {
    const fake = fakeDb(
      Array.from({ length: UNUSED_PHOTOS_MAX_BATCHES + 5 }, () =>
        names(UNUSED_PHOTOS_BATCH_SIZE),
      ),
    );
    await deleteUnusedProductPhotos(fake.deps);
    expect(fake.remove).toHaveBeenCalledTimes(UNUSED_PHOTOS_MAX_BATCHES);
  });

  it("一覧を読めないときと、消す操作が失敗したときは、エラーにする", async () => {
    const error = new Error("接続できない");
    const failedRemove = fakeDb([names(1)], () => ({ data: null, error }));
    await expect(deleteUnusedProductPhotos(failedRemove.deps)).rejects.toBe(
      error,
    );
    const failedList = fakeDb([]);
    failedList.rpc.mockResolvedValue({ data: null, error } as never);
    await expect(deleteUnusedProductPhotos(failedList.deps)).rejects.toBe(
      error,
    );
  });
});

// 管理者が公開停止にした商品の写真を、前の URL で読めなくする処理(Issue #464。FR-178、OPS-051)。
// データベースの関数が、置き換える写真を選ぶ条件と、場所を書き換える条件は、pgTAP のテスト
// (supabase/tests/database/product_hides.test.sql)で確かめている。
describe("replaceHiddenProductPhotos", () => {
  const PRODUCT_ID = "50000000-0000-4000-8000-000000000001";
  const OLD = `${PRODUCER_ID}/old.jpg`;
  const NEW = `${PRODUCER_ID}/new-1.jpg`;
  const photo = (path = OLD) => ({
    product_id: PRODUCT_ID,
    producer_id: PRODUCER_ID,
    path,
  });

  type Options = {
    // 置き換える写真を返す関数が、呼ばれるたびに返す並び。
    lists: ReturnType<typeof photo>[][];
    listError?: unknown;
    copyError?: unknown;
    outcome?: string;
    replaceError?: { message: string } | null;
    removeOld?: { data: string[] | null; error: unknown };
  };

  function setup(options: Options) {
    const calls: string[] = [];
    const lists = [...options.lists];
    const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
      if (name === "product_list_hidden_photos") {
        calls.push("list");
        return options.listError
          ? { data: null, error: options.listError }
          : { data: lists.shift() ?? [], error: null };
      }
      calls.push(
        `replace ${String(args.p_product_id)} ${String(args.p_old_path)} -> ${String(args.p_new_path)}`,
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
    } as unknown as Parameters<typeof replaceHiddenProductPhotos>[0];
    return { deps, calls, rpc, from };
  }

  it("新しい名前にコピーし、場所を書き換えてから、前のファイルを消す(この順で行う)", async () => {
    const { deps, calls, rpc, from } = setup({ lists: [[photo()]] });
    expect(await replaceHiddenProductPhotos(deps, PRODUCT_ID)).toEqual({
      replaced: 1,
      failed: 0,
    });
    expect(calls).toEqual([
      "list",
      `copy ${OLD} -> ${NEW}`,
      `replace ${PRODUCT_ID} ${OLD} -> ${NEW}`,
      `remove ${OLD}`,
    ]);
    expect(from).toHaveBeenCalledWith(PRODUCT_PHOTO_BUCKET);
    // 商品を渡したときは、その商品の写真だけを選ぶ(公開停止にした直後)。
    expect(rpc).toHaveBeenCalledWith("product_list_hidden_photos", {
      p_limit: HIDDEN_PHOTOS_BATCH_SIZE,
      p_product_id: PRODUCT_ID,
    });
  });

  it("商品を渡さないときは、すべての商品の残りを選ぶ(5分ごとの処理)", async () => {
    const { deps, rpc } = setup({ lists: [[]] });
    expect(await replaceHiddenProductPhotos(deps)).toEqual({
      replaced: 0,
      failed: 0,
    });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("product_list_hidden_photos", {
      p_limit: HIDDEN_PHOTOS_BATCH_SIZE,
    });
  });

  it("ほかの商品が使っている写真(replaced_in_use)は、場所を書き換え、前のファイルを消さない", async () => {
    const { deps, calls } = setup({
      lists: [[photo()]],
      outcome: "replaced_in_use",
    });
    expect(await replaceHiddenProductPhotos(deps, PRODUCT_ID)).toEqual({
      replaced: 1,
      failed: 0,
    });
    // コピーした商品が、同じファイルを使っている。その商品の表示を変えないため、前のファイルを残す。
    expect(calls).toEqual([
      "list",
      `copy ${OLD} -> ${NEW}`,
      `replace ${PRODUCT_ID} ${OLD} -> ${NEW}`,
    ]);
  });

  it("コピーできなかった写真は、場所を書き換えず、前のファイルも消さない(写真を失わない)", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const { deps, calls } = setup({
      lists: [[photo()]],
      copyError: new Error("コピーできない"),
    });
    expect(await replaceHiddenProductPhotos(deps, PRODUCT_ID)).toEqual({
      replaced: 0,
      failed: 1,
    });
    expect(calls).toEqual(["list", `copy ${OLD} -> ${NEW}`]);
    logged.mockRestore();
  });

  it.each(["not_hidden", "not_used"])(
    "置き換える必要がなくなっていたとき(%s)は、コピーしたファイルを消し、失敗に数えない",
    async (outcome) => {
      const logged = vi.spyOn(console, "error").mockImplementation(() => {});
      const { deps, calls } = setup({ lists: [[photo()]], outcome });
      expect(await replaceHiddenProductPhotos(deps, PRODUCT_ID)).toEqual({
        replaced: 0,
        failed: 0,
      });
      // 前のファイルは消さない(公開停止を解除した商品と、森びとが差し替えた写真を、失わない)。
      expect(calls).toEqual([
        "list",
        `copy ${OLD} -> ${NEW}`,
        `replace ${PRODUCT_ID} ${OLD} -> ${NEW}`,
        `remove ${NEW}`,
      ]);
      expect(logged).not.toHaveBeenCalled();
      logged.mockRestore();
    },
  );

  it.each(["new_photo_missing", "invalid", "not_found", "something_else"])(
    "場所を書き換えられなかったとき(%s)は、コピーしたファイルを消し、失敗に数える",
    async (outcome) => {
      const logged = vi.spyOn(console, "error").mockImplementation(() => {});
      const { deps, calls } = setup({ lists: [[photo()]], outcome });
      expect(await replaceHiddenProductPhotos(deps, PRODUCT_ID)).toEqual({
        replaced: 0,
        failed: 1,
      });
      expect(calls.at(-1)).toBe(`remove ${NEW}`);
      expect(calls).not.toContain(`remove ${OLD}`);
      expect(logged).toHaveBeenCalledTimes(1);
      logged.mockRestore();
    },
  );

  it("書き換えの関数が誤りを返したときは、コピーしたファイルを消し、失敗に数える", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const { deps, calls } = setup({
      lists: [[photo()]],
      replaceError: { message: "接続できない" },
    });
    expect(await replaceHiddenProductPhotos(deps, PRODUCT_ID)).toEqual({
      replaced: 0,
      failed: 1,
    });
    expect(calls.at(-1)).toBe(`remove ${NEW}`);
    expect(calls).not.toContain(`remove ${OLD}`);
    logged.mockRestore();
  });

  it.each([
    ["誤りを返した", { data: null, error: new Error("消せない") }],
    ["1つも消さなかった", { data: [], error: null }],
  ])(
    "前のファイルを消す操作が%sときは、失敗に数える(1日1回の処理が消すまで、前の URL で読める)",
    async (_name, removeOld) => {
      const logged = vi.spyOn(console, "error").mockImplementation(() => {});
      const { deps } = setup({ lists: [[photo()]], removeOld });
      expect(await replaceHiddenProductPhotos(deps, PRODUCT_ID)).toEqual({
        replaced: 0,
        failed: 1,
      });
      expect(logged).toHaveBeenCalledTimes(1);
      logged.mockRestore();
    },
  );

  it("1つが失敗しても、残りの写真は置き換える", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const other = `${PRODUCER_ID}/other.jpg`;
    const { deps, calls } = setup({
      lists: [[photo(), photo(other)]],
      removeOld: { data: null, error: new Error("消せない") },
    });
    expect(await replaceHiddenProductPhotos(deps)).toEqual({
      replaced: 1,
      failed: 1,
    });
    expect(calls).toContain(`remove ${other}`);
    logged.mockRestore();
  });

  it("上限の数まで返ったときは、次の分を選び、上限の回数で止める(OPS-031)", async () => {
    const full = (batch: number) =>
      Array.from({ length: HIDDEN_PHOTOS_BATCH_SIZE }, (_, i) =>
        photo(`${PRODUCER_ID}/b${batch}-${i}.jpg`),
      );
    const { deps, rpc } = setup({
      lists: Array.from({ length: HIDDEN_PHOTOS_MAX_BATCHES + 1 }, (_, i) =>
        full(i),
      ),
    });
    expect(await replaceHiddenProductPhotos(deps)).toEqual({
      replaced: HIDDEN_PHOTOS_BATCH_SIZE * HIDDEN_PHOTOS_MAX_BATCHES,
      failed: 0,
    });
    expect(
      rpc.mock.calls.filter(([name]) => name === "product_list_hidden_photos"),
    ).toHaveLength(HIDDEN_PHOTOS_MAX_BATCHES);
  });

  it("上限より少ない回のあとは、残りがないため、次の分を選ばない", async () => {
    const { deps, rpc } = setup({ lists: [[photo()], [photo()]] });
    await replaceHiddenProductPhotos(deps);
    expect(
      rpc.mock.calls.filter(([name]) => name === "product_list_hidden_photos"),
    ).toHaveLength(1);
  });

  it("1つも進まなかった回のあとは、同じ写真を選び続けないよう、止める", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const full = Array.from({ length: HIDDEN_PHOTOS_BATCH_SIZE }, (_, i) =>
      photo(`${PRODUCER_ID}/a${i}.jpg`),
    );
    const { deps, rpc } = setup({
      lists: [full, full],
      copyError: new Error("コピーできない"),
    });
    expect(await replaceHiddenProductPhotos(deps)).toEqual({
      replaced: 0,
      failed: HIDDEN_PHOTOS_BATCH_SIZE,
    });
    expect(
      rpc.mock.calls.filter(([name]) => name === "product_list_hidden_photos"),
    ).toHaveLength(1);
    logged.mockRestore();
  });

  it("置き換える写真を選べなかったときは、誤りを投げる", async () => {
    const { deps } = setup({ lists: [], listError: new Error("読めない") });
    await expect(replaceHiddenProductPhotos(deps)).rejects.toThrow("読めない");
  });
});
