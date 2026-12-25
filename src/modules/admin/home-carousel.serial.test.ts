import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createHomeCarouselSlide } from "../../../tests/support/home-carousel-fixtures";
import {
  createTestSupabase,
  openTestDatabase,
  resetDatabase,
} from "../../../tests/support/supabase";
import {
  deleteUnusedHomeCarouselPhotos,
  HOME_CAROUSEL_PHOTO_BUCKET,
} from "./home-carousel";

// カルーセルの、使われていない画像のファイルの削除(Issue #448。OPS-043)を、ローカルの Supabase のファイルの保存で確かめる。
// 置き場所のすべてのファイルを扱うため、ほかのテストと同時に動かさない。

const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], {
  type: "image/jpeg",
});

describe("ローカルの Supabase のファイルの保存", () => {
  const db = createTestSupabase();
  const bucket = db.storage.from(HOME_CAROUSEL_PHOTO_BUCKET);

  // 画像を置き、置いた日時を、時間がたつのを待たずに過去にする(TST-025)。
  async function put(ageHours: number): Promise<string> {
    const path = `${randomUUID()}.jpg`;
    const { error } = await bucket.upload(path, jpeg);
    if (error) {
      throw error;
    }
    const sql = openTestDatabase();
    try {
      await sql`
        update storage.objects set created_at = now() - make_interval(hours => ${ageHours})
        where bucket_id = ${HOME_CAROUSEL_PHOTO_BUCKET} and name = ${path}
      `;
    } finally {
      await sql.end();
    }
    return path;
  }

  async function publicStatus(path: string): Promise<number> {
    const response = await fetch(bucket.getPublicUrl(path).data.publicUrl, {
      cache: "no-store",
    });
    return response.status;
  }

  beforeAll(resetDatabase);
  afterAll(resetDatabase);

  it("どの画像にも使われておらず、置いてから1日を過ぎたファイルだけを消す。消したファイルは、公開の URL で読めなくなる(OPS-043)", async () => {
    const used = await put(48);
    const unusedOld = await put(25);
    const unusedNew = await put(1);
    await createHomeCarouselSlide({
      heading: "使っている画像",
      photoPath: used,
    });
    expect(await publicStatus(unusedOld)).toBe(200);

    expect(await deleteUnusedHomeCarouselPhotos({ db })).toEqual({
      deleted: 1,
      failed: 0,
    });

    expect(await publicStatus(unusedOld)).toBeGreaterThanOrEqual(400);
    expect(await publicStatus(used)).toBe(200);
    expect(await publicStatus(unusedNew)).toBe(200);

    // もう一度動かしても、消すものはない(OPS-032)。
    expect(await deleteUnusedHomeCarouselPhotos({ db })).toEqual({
      deleted: 0,
      failed: 0,
    });

    await bucket.remove([used, unusedNew]);
  });
});
