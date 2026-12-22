import { describe, expect, it, vi } from "vitest";

import {
  createProducerPhotoUpload,
  deleteUnusedProducerPhotos,
  producerPhotoUrl,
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
