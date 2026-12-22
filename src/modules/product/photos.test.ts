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
  productPhotoUrl,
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
