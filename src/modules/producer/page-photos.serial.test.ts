import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  createProducer,
  removeProducerRole,
} from "../../../tests/support/producer-fixtures";
import {
  createTestSupabase,
  openTestDatabase,
  resetDatabase,
} from "../../../tests/support/supabase";
import {
  deleteUnusedProducerPhotos,
  PRODUCER_PHOTO_BUCKET,
  replaceHiddenPagePhotos,
} from "./page-photos";

// 管理者が公開停止にしたページの画像の置き換え(Issue #420。FR-301、TRN-065、OPS-051)を、ローカルの Supabase のファイルの保存で確かめる。
// 役割が外れた生産者のページの画像の削除(Issue #421。NFR-024、OPS-043)も、ここで確かめる。
// すべての生産者の、公開停止のページの画像と、使われていない画像を扱うため、ほかのテストと同時に動かさない。

const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], {
  type: "image/jpeg",
});

describe("ローカルの Supabase のファイルの保存", () => {
  const db = createTestSupabase();
  const bucket = db.storage.from(PRODUCER_PHOTO_BUCKET);

  // 画像を置き、置いた日時を、時間がたつのを待たずに過去にする(TST-025)。
  async function put(producerId: string, ageMinutes: number): Promise<string> {
    const path = `${producerId}/${randomUUID()}.jpg`;
    const { error } = await bucket.upload(path, jpeg);
    if (error) {
      throw error;
    }
    const sql = openTestDatabase();
    try {
      await sql`
        update storage.objects set created_at = now() - make_interval(mins => ${ageMinutes})
        where bucket_id = ${PRODUCER_PHOTO_BUCKET} and name = ${path}
      `;
    } finally {
      await sql.end();
    }
    return path;
  }

  // ページの画像と、記事の画像を入れ、hiddenMinutesAgo を渡したときは、その時刻に公開停止にしたことにする。
  async function setPage(
    producerId: string,
    page: {
      cover: string;
      profile: string | null;
      article: string;
      hiddenMinutesAgo: number | null;
    },
  ): Promise<void> {
    const sql = openTestDatabase();
    try {
      await sql`
        update public.producer_pages
        set cover_photo_path = ${page.cover},
            profile_photo_path = ${page.profile},
            hidden_at = now() - make_interval(mins => ${page.hiddenMinutesAgo})
        where producer_id = ${producerId}
      `;
      await sql`
        insert into public.producer_page_articles (producer_id, sort_order, photo_path, heading, body)
        values (${producerId}, 1, ${page.article}, '見出し', '本文')
      `;
    } finally {
      await sql.end();
    }
  }

  async function readPaths(producerId: string) {
    const sql = openTestDatabase();
    try {
      const [row] = await sql<
        { cover: string; profile: string | null; article: string }[]
      >`
        select pg.cover_photo_path as cover, pg.profile_photo_path as profile, a.photo_path as article
        from public.producer_pages pg
        join public.producer_page_articles a on a.producer_id = pg.producer_id
        where pg.producer_id = ${producerId}
      `;
      return row;
    } finally {
      await sql.end();
    }
  }

  // ログインしていない人が、公開の URL で読んだときの応答の状態。
  async function publicStatus(path: string): Promise<number> {
    const response = await fetch(bucket.getPublicUrl(path).data.publicUrl, {
      cache: "no-store",
    });
    return response.status;
  }

  beforeAll(resetDatabase);
  afterAll(resetDatabase);

  it("公開停止のページの、公開停止にする前に置いた画像を、新しい名前に置き換え、ログインしていない人が前の URL で読めないようにする(FR-301)", async () => {
    const hidden = await createProducer(db);
    const shown = await createProducer(db);
    // 公開停止にしたのは30分前。カバー画像と記事の画像は、その前に置いたもの。プロフィール画像は、公開停止の間に生産者が送ったもの。
    const oldCover = await put(hidden.producerId, 120);
    const oldArticle = await put(hidden.producerId, 60);
    const newProfile = await put(hidden.producerId, 10);
    await setPage(hidden.producerId, {
      cover: oldCover,
      profile: newProfile,
      article: oldArticle,
      hiddenMinutesAgo: 30,
    });
    const shownCover = await put(shown.producerId, 120);
    const shownArticle = await put(shown.producerId, 120);
    await setPage(shown.producerId, {
      cover: shownCover,
      profile: null,
      article: shownArticle,
      hiddenMinutesAgo: null,
    });
    expect(await publicStatus(oldCover)).toBe(200);

    const result = await replaceHiddenPagePhotos({ db, newId: randomUUID });

    expect(result).toEqual({ replaced: 2, failed: 0 });
    const after = await readPaths(hidden.producerId);
    const ownPath = new RegExp(`^${hidden.producerId}/[0-9a-f-]{36}\\.jpg$`);
    expect(after.cover).toMatch(ownPath);
    expect(after.article).toMatch(ownPath);
    expect(after.cover).not.toBe(oldCover);
    expect(after.article).not.toBe(oldArticle);
    expect(after.cover).not.toBe(after.article);
    // 前の URL では読めず、新しい場所の画像は読める(生産者の画面と、管理者の確認に使う)。
    expect(await publicStatus(oldCover)).toBeGreaterThanOrEqual(400);
    expect(await publicStatus(oldArticle)).toBeGreaterThanOrEqual(400);
    expect(await publicStatus(after.cover)).toBe(200);
    expect(await publicStatus(after.article)).toBe(200);
    // 公開停止の間に送った画像と、公開停止でないページの画像は、そのままである。
    expect(after.profile).toBe(newProfile);
    expect(await publicStatus(newProfile)).toBe(200);
    expect(await readPaths(shown.producerId)).toEqual({
      cover: shownCover,
      profile: null,
      article: shownArticle,
    });
    expect(await publicStatus(shownCover)).toBe(200);

    // もう一度動かしても、置き換える画像はない(OPS-032)。
    expect(await replaceHiddenPagePhotos({ db, newId: randomUUID })).toEqual({
      replaced: 0,
      failed: 0,
    });
    expect(await readPaths(hidden.producerId)).toEqual(after);

    await bucket.remove([
      after.cover,
      after.article,
      newProfile,
      shownCover,
      shownArticle,
    ]);
  });

  it("生産者を渡したときは、その生産者の画像だけを置き換える(公開停止にした直後の処理)", async () => {
    const first = await createProducer(db);
    const second = await createProducer(db);
    const paths: string[] = [];
    for (const producer of [first, second]) {
      const cover = await put(producer.producerId, 120);
      const article = await put(producer.producerId, 120);
      paths.push(cover, article);
      await setPage(producer.producerId, {
        cover,
        profile: null,
        article,
        hiddenMinutesAgo: 30,
      });
    }

    expect(
      await replaceHiddenPagePhotos(
        { db, newId: randomUUID },
        first.producerId,
      ),
    ).toEqual({ replaced: 2, failed: 0 });

    const firstAfter = await readPaths(first.producerId);
    expect(firstAfter.cover).not.toBe(paths[0]);
    expect(await readPaths(second.producerId)).toEqual({
      cover: paths[2],
      profile: null,
      article: paths[3],
    });
    expect(await publicStatus(paths[0])).toBeGreaterThanOrEqual(400);
    expect(await publicStatus(paths[2])).toBe(200);

    await bucket.remove([
      firstAfter.cover,
      firstAfter.article,
      paths[2],
      paths[3],
    ]);
  });

  it("役割が外れた生産者のページの画像と記事の画像を、使われていない画像として削除し、ログインしていない人が読めないようにする(NFR-024、OPS-043)", async () => {
    const leaving = await createProducer(db);
    const staying = await createProducer(db);
    // どの画像も、置いてから25時間たっている(使われていなければ、削除の対象になる)。
    const cover = await put(leaving.producerId, 25 * 60);
    const profile = await put(leaving.producerId, 25 * 60);
    const article = await put(leaving.producerId, 25 * 60);
    await setPage(leaving.producerId, {
      cover,
      profile,
      article,
      hiddenMinutesAgo: null,
    });
    const stayingCover = await put(staying.producerId, 25 * 60);
    const stayingArticle = await put(staying.producerId, 25 * 60);
    await setPage(staying.producerId, {
      cover: stayingCover,
      profile: null,
      article: stayingArticle,
      hiddenMinutesAgo: null,
    });

    // 役割が外れる前は、使われている画像のため、削除しない。
    expect((await deleteUnusedProducerPhotos({ db })).failed).toBe(0);
    expect(await publicStatus(cover)).toBe(200);
    expect(await publicStatus(profile)).toBe(200);
    expect(await publicStatus(article)).toBe(200);

    await removeProducerRole(leaving.producerId);

    expect((await deleteUnusedProducerPhotos({ db })).failed).toBe(0);
    expect(await publicStatus(cover)).toBeGreaterThanOrEqual(400);
    expect(await publicStatus(profile)).toBeGreaterThanOrEqual(400);
    expect(await publicStatus(article)).toBeGreaterThanOrEqual(400);
    // 役割が外れていない生産者の画像は、そのままである。
    expect(await publicStatus(stayingCover)).toBe(200);
    expect(await publicStatus(stayingArticle)).toBe(200);

    await bucket.remove([stayingCover, stayingArticle]);
  });
});
