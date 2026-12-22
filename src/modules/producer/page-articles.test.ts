import { describe, expect, it, vi } from "vitest";

import {
  type ArticleInput,
  createArticle,
  deleteArticle,
  getOwnArticle,
  listOwnArticles,
  listPublicArticles,
  moveArticle,
  updateArticle,
  validateArticle,
} from "./page-articles";

// 生産者のページの紹介の記事(Issue #419)。データベースを置き換えて、入力の確かめと、呼び出し方を確かめる。行ごとの決まり、
// 10件の上限、書き込みの関数の確かめは、pgTAP のテスト(supabase/tests/database/producer_page_articles.test.sql)で行う。

const PRODUCER_ID = "30000000-0000-4000-8000-000000000001";
const ARTICLE_ID = "40000000-0000-4000-8000-000000000001";
const ACCESS_TOKEN = "access-token";
const owner = { accessToken: ACCESS_TOKEN, producerId: PRODUCER_ID };

const input: ArticleInput = {
  photoPath: "a/photo.jpg",
  heading: "見出し",
  body: "本文",
};

describe("validateArticle", () => {
  it("前後の空白を外し、見出しの改行は空白に直し、本文の中の改行は残す", () => {
    expect(
      validateArticle({
        photoPath: "a/photo.jpg",
        heading: " 朝に\r\n焼きます ",
        body: "\n 1行目。\r\n2行目。\n",
      }),
    ).toEqual({
      ok: true,
      value: {
        photoPath: "a/photo.jpg",
        heading: "朝に 焼きます",
        body: "1行目。\n2行目。",
      },
    });
  });

  it("画像、見出し、本文は、どれも要る(FR-291)", () => {
    expect(
      validateArticle({ photoPath: "", heading: " ", body: "\n" }),
    ).toEqual({
      ok: false,
      errors: {
        photoPath: "required",
        heading: "required",
        body: "required",
      },
    });
    expect(validateArticle({ ...input, photoPath: "" })).toEqual({
      ok: false,
      errors: { photoPath: "required" },
    });
    expect(validateArticle({ ...input, heading: "" })).toEqual({
      ok: false,
      errors: { heading: "required" },
    });
    expect(validateArticle({ ...input, body: "" })).toEqual({
      ok: false,
      errors: { body: "required" },
    });
  });

  it("上限の長さちょうどは受け付け(サロゲートペアは1文字)、超えると断る", () => {
    expect(
      validateArticle({
        ...input,
        heading: "𠮷".repeat(40),
        body: "𠮷".repeat(1000),
      }).ok,
    ).toBe(true);
    expect(validateArticle({ ...input, heading: "𠮷".repeat(41) })).toEqual({
      ok: false,
      errors: { heading: "too_long" },
    });
    expect(validateArticle({ ...input, body: "𠮷".repeat(1001) })).toEqual({
      ok: false,
      errors: { body: "too_long" },
    });
  });

  it("送るときに CRLF になった改行を、1文字と数える", () => {
    const line = "あ".repeat(499);
    expect(validateArticle({ ...input, body: `${line}\r\n${line}い` }).ok).toBe(
      true,
    );
    expect(
      validateArticle({ ...input, body: `${line}\r\n${line}いう` }),
    ).toEqual({ ok: false, errors: { body: "too_long" } });
  });
});

type Result = { data: unknown; error: unknown };

function fakeClient(result: Result) {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    order: vi.fn(async () => result),
    maybeSingle: vi.fn(async () => result),
  };
  const from = vi.fn(() => query);
  const rpc = vi.fn(async () => result);
  const create = vi.fn(() => ({ from, rpc }));
  const deps = {
    createUserClient: create,
    createPublicClient: create,
  } as unknown as Parameters<typeof listOwnArticles>[0] &
    Parameters<typeof listPublicArticles>[0];
  return { deps, create, from, query, rpc };
}

describe("記事の読み取り", () => {
  const row = {
    id: ARTICLE_ID,
    photo_path: "a/photo.jpg",
    heading: "見出し",
    body: "本文",
  };
  const article = {
    id: ARTICLE_ID,
    photoPath: "a/photo.jpg",
    heading: "見出し",
    body: "本文",
  };

  it("自分の記事は、その人のアクセストークンで、生産者の id でも絞り、並べる順に読む", async () => {
    const fake = fakeClient({ data: [row], error: null });
    expect(await listOwnArticles(fake.deps, owner)).toEqual([article]);
    expect(fake.create).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(fake.from).toHaveBeenCalledWith("producer_page_articles");
    expect(fake.query.eq).toHaveBeenCalledWith("producer_id", PRODUCER_ID);
    expect(fake.query.order).toHaveBeenCalledWith("sort_order", {
      ascending: true,
    });
  });

  it("公開のページの記事は、ログインしていない人の立場で、その生産者の分を読む", async () => {
    const fake = fakeClient({ data: [row], error: null });
    expect(await listPublicArticles(fake.deps, PRODUCER_ID)).toEqual([article]);
    expect(fake.create).toHaveBeenCalledWith();
    expect(fake.query.eq).toHaveBeenCalledWith("producer_id", PRODUCER_ID);
    expect(fake.query.order).toHaveBeenCalledWith("sort_order", {
      ascending: true,
    });
  });

  it("生産者の id の形でない値は、データベースを呼ばずに、空を返す", async () => {
    const fake = fakeClient({ data: [row], error: null });
    expect(await listPublicArticles(fake.deps, "abc")).toEqual([]);
    expect(fake.create).not.toHaveBeenCalled();
  });

  it("1件の読み取りは、生産者の id と記事の id の両方で絞る", async () => {
    const fake = fakeClient({ data: row, error: null });
    expect(await getOwnArticle(fake.deps, owner, ARTICLE_ID)).toEqual(article);
    expect(fake.create).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(fake.query.eq).toHaveBeenCalledWith("producer_id", PRODUCER_ID);
    expect(fake.query.eq).toHaveBeenCalledWith("id", ARTICLE_ID);
  });

  it("自分の記事にないときと、id の形でない値には、null を返す", async () => {
    const missing = fakeClient({ data: null, error: null });
    expect(await getOwnArticle(missing.deps, owner, ARTICLE_ID)).toBeNull();
    const fake = fakeClient({ data: row, error: null });
    expect(await getOwnArticle(fake.deps, owner, "new")).toBeNull();
    expect(fake.create).not.toHaveBeenCalled();
  });

  it("読み取りの誤りは、そのまま投げる", async () => {
    const error = new Error("db");
    const fake = fakeClient({ data: null, error });
    await expect(listOwnArticles(fake.deps, owner)).rejects.toBe(error);
    await expect(listPublicArticles(fake.deps, PRODUCER_ID)).rejects.toBe(
      error,
    );
    await expect(getOwnArticle(fake.deps, owner, ARTICLE_ID)).rejects.toBe(
      error,
    );
  });
});

describe("記事の書き込み", () => {
  it("登録は、その人のアクセストークンで、3つの値を渡す", async () => {
    const fake = fakeClient({ data: "saved", error: null });
    expect(await createArticle(fake.deps, ACCESS_TOKEN, input)).toBe("saved");
    expect(fake.create).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(fake.rpc).toHaveBeenCalledWith("producer_create_page_article", {
      p_photo_path: "a/photo.jpg",
      p_heading: "見出し",
      p_body: "本文",
    });
  });

  it("更新は、記事の id も渡す", async () => {
    const fake = fakeClient({ data: "saved", error: null });
    expect(
      await updateArticle(fake.deps, ACCESS_TOKEN, ARTICLE_ID, input),
    ).toBe("saved");
    expect(fake.create).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(fake.rpc).toHaveBeenCalledWith("producer_update_page_article", {
      p_article_id: ARTICLE_ID,
      p_photo_path: "a/photo.jpg",
      p_heading: "見出し",
      p_body: "本文",
    });
  });

  it("削除と、順を変える操作は、記事の id(と位置)を渡す", async () => {
    const deleted = fakeClient({ data: "deleted", error: null });
    expect(await deleteArticle(deleted.deps, ACCESS_TOKEN, ARTICLE_ID)).toBe(
      "deleted",
    );
    expect(deleted.create).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(deleted.rpc).toHaveBeenCalledWith("producer_delete_page_article", {
      p_article_id: ARTICLE_ID,
    });
    const moved = fakeClient({ data: "moved", error: null });
    expect(await moveArticle(moved.deps, ACCESS_TOKEN, ARTICLE_ID, 2)).toBe(
      "moved",
    );
    expect(moved.create).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(moved.rpc).toHaveBeenCalledWith("producer_move_page_article", {
      p_article_id: ARTICLE_ID,
      p_position: 2,
    });
  });

  it("id の形でない値は、データベースを呼ばずに not_found を返す", async () => {
    const fake = fakeClient({ data: "saved", error: null });
    expect(await updateArticle(fake.deps, ACCESS_TOKEN, "x", input)).toBe(
      "not_found",
    );
    expect(await deleteArticle(fake.deps, ACCESS_TOKEN, "x")).toBe("not_found");
    expect(await moveArticle(fake.deps, ACCESS_TOKEN, "x", 1)).toBe(
      "not_found",
    );
    expect(fake.create).not.toHaveBeenCalled();
  });

  it("整数でない位置は、データベースを呼ばずに invalid を返す", async () => {
    const fake = fakeClient({ data: "moved", error: null });
    for (const position of [Number.NaN, 1.5, Number.POSITIVE_INFINITY]) {
      expect(
        await moveArticle(fake.deps, ACCESS_TOKEN, ARTICLE_ID, position),
      ).toBe("invalid");
    }
    expect(fake.create).not.toHaveBeenCalled();
  });

  it.each(["invalid", "photo_missing", "limit_reached", "not_producer"])(
    "登録は、データベースの関数の %s を、そのまま返す",
    async (status) => {
      const fake = fakeClient({ data: status, error: null });
      expect(await createArticle(fake.deps, ACCESS_TOKEN, input)).toBe(status);
    },
  );

  it.each(["invalid", "photo_missing", "not_found", "not_producer"])(
    "更新は、データベースの関数の %s を、そのまま返す",
    async (status) => {
      const fake = fakeClient({ data: status, error: null });
      expect(
        await updateArticle(fake.deps, ACCESS_TOKEN, ARTICLE_ID, input),
      ).toBe(status);
    },
  );

  it.each(["not_found", "not_producer"])(
    "削除は、データベースの関数の %s を、そのまま返す",
    async (status) => {
      const fake = fakeClient({ data: status, error: null });
      expect(await deleteArticle(fake.deps, ACCESS_TOKEN, ARTICLE_ID)).toBe(
        status,
      );
    },
  );

  it.each(["unchanged", "invalid", "not_found", "not_producer"])(
    "順を変える操作は、データベースの関数の %s を、そのまま返す",
    async (status) => {
      const fake = fakeClient({ data: status, error: null });
      expect(await moveArticle(fake.deps, ACCESS_TOKEN, ARTICLE_ID, 1)).toBe(
        status,
      );
    },
  );

  it("知らない結果と、呼び出しの誤りは、投げる", async () => {
    const unknown = fakeClient({ data: "unknown", error: null });
    const message = "紹介の記事の書き込みの結果が正しくありません";
    await expect(
      createArticle(unknown.deps, ACCESS_TOKEN, input),
    ).rejects.toThrow(message);
    await expect(
      updateArticle(unknown.deps, ACCESS_TOKEN, ARTICLE_ID, input),
    ).rejects.toThrow(message);
    // 登録の結果(saved)は、削除と、順を変える操作の結果ではない。
    const saved = fakeClient({ data: "saved", error: null });
    await expect(
      deleteArticle(saved.deps, ACCESS_TOKEN, ARTICLE_ID),
    ).rejects.toThrow(message);
    await expect(
      moveArticle(saved.deps, ACCESS_TOKEN, ARTICLE_ID, 1),
    ).rejects.toThrow(message);
    const error = new Error("db");
    const failed = fakeClient({ data: null, error });
    await expect(createArticle(failed.deps, ACCESS_TOKEN, input)).rejects.toBe(
      error,
    );
    await expect(
      updateArticle(failed.deps, ACCESS_TOKEN, ARTICLE_ID, input),
    ).rejects.toBe(error);
    await expect(
      deleteArticle(failed.deps, ACCESS_TOKEN, ARTICLE_ID),
    ).rejects.toBe(error);
    await expect(
      moveArticle(failed.deps, ACCESS_TOKEN, ARTICLE_ID, 1),
    ).rejects.toBe(error);
  });
});
