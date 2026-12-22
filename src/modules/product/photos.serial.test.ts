import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { PHOTO_MAX_BYTES } from "@/lib/photo-limits";

import { createProducer } from "../../../tests/support/producer-fixtures";
import { createProduct } from "../../../tests/support/product-fixtures";
import {
  createTestAnonClient,
  createTestSupabase,
  openTestDatabase,
  resetDatabase,
} from "../../../tests/support/supabase";
import { PRODUCT_PHOTO_BUCKET } from "./photo-limits";
import { deleteUnusedProductPhotos } from "./photos";

// 商品の写真のファイル(Issue #413)を、ローカルの Supabase のファイルの保存で確かめる。
// 使われていない写真を消す処理(OPS-043)は、すべての写真を扱うため、ほかのテストと同時に動かさない。

const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], {
  type: "image/jpeg",
});

describe("ローカルの Supabase のファイルの保存", () => {
  const db = createTestSupabase();
  const bucket = db.storage.from(PRODUCT_PHOTO_BUCKET);

  // 写真を置き、置いた日時を、時間がたつのを待たずに過去にする(TST-025)。
  async function put(path: string, ageHours: number): Promise<void> {
    const { error } = await bucket.upload(path, jpeg);
    if (error) {
      throw error;
    }
    const sql = openTestDatabase();
    try {
      await sql`
        update storage.objects set created_at = now() - make_interval(hours => ${ageHours})
        where bucket_id = ${PRODUCT_PHOTO_BUCKET} and name = ${path}
      `;
    } finally {
      await sql.end();
    }
  }

  async function exists(path: string): Promise<boolean> {
    const { data } = await bucket.exists(path);
    return data;
  }

  beforeAll(resetDatabase);
  afterAll(resetDatabase);

  it("使われておらず、1日を過ぎた写真だけを消す(OPS-043)", async () => {
    const { producerId } = await createProducer(db);
    const path = () => `${producerId}/${randomUUID()}.jpg`;
    const used = path();
    const unusedOld = path();
    const unusedNew = path();
    await put(used, 48);
    await put(unusedOld, 25);
    await put(unusedNew, 23);
    await createProduct(producerId, {
      name: "写真のある商品",
      status: "published",
      photoPaths: [used],
    });

    const result = await deleteUnusedProductPhotos({ db });

    expect(result.failed).toBe(0);
    expect(result.deleted).toBeGreaterThanOrEqual(1);
    expect(await exists(used)).toBe(true);
    expect(await exists(unusedOld)).toBe(false);
    expect(await exists(unusedNew)).toBe(true);
    await bucket.remove([used, unusedNew]);
  });

  it("JPEG でないファイルと、10MB を超えるファイルは受け取らない(FR-328、FR-330)", async () => {
    const id = randomUUID();
    const html = await bucket.upload(
      `${id}/${randomUUID()}.jpg`,
      new Blob(["<script></script>"], { type: "text/html" }),
      { contentType: "text/html" },
    );
    expect(html.error).not.toBeNull();
    const large = await bucket.upload(
      `${id}/${randomUUID()}.jpg`,
      new Blob([new Uint8Array(PHOTO_MAX_BYTES + 1)], { type: "image/jpeg" }),
    );
    expect(large.error).not.toBeNull();
  });

  it("ログインしていない人は、送る URL を出せず、写真を送れない(NFR-011)", async () => {
    const anon = createTestAnonClient().storage.from(PRODUCT_PHOTO_BUCKET);
    const path = `${randomUUID()}/${randomUUID()}.jpg`;
    expect((await anon.createSignedUploadUrl(path)).error).not.toBeNull();
    expect((await anon.upload(path, jpeg)).error).not.toBeNull();
  });
});
