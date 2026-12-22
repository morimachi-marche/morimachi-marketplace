import { beforeEach, describe, expect, it, vi } from "vitest";

// 入口は、入力を確かめ、モジュールを呼ぶだけである(SYS-050)。入力の確かめは、モジュールの単体テスト
// (src/modules/producer/page-articles.test.ts)で、書き込みの関数がログインの状態と役割を確かめることは、pgTAP のテスト
// (supabase/tests/database/producer_page_articles.test.sql)で確かめる。ここでは、モジュールと Next.js を置き換え、
// 紹介の記事の画面の入口の決まり(ログインしていないとき、入力の誤り、結果ごとの行き先)を確かめる。

const mocks = vi.hoisted(() => ({
  getLoggedInMember: vi.fn(),
  createProducerPageArticle: vi.fn(),
  updateProducerPageArticle: vi.fn(),
  deleteProducerPageArticle: vi.fn(),
  moveProducerPageArticle: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: mocks.refresh }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
  notFound: () => {
    throw new Error("notFound");
  },
}));
vi.mock("@/lib/current-member", () => ({
  getLoggedInMember: mocks.getLoggedInMember,
}));
vi.mock("@/modules/producer", async () => {
  const articles = await vi.importActual<
    typeof import("@/modules/producer/page-articles")
  >("@/modules/producer/page-articles");
  return {
    validateArticle: articles.validateArticle,
    createProducerPageArticle: mocks.createProducerPageArticle,
    updateProducerPageArticle: mocks.updateProducerPageArticle,
    deleteProducerPageArticle: mocks.deleteProducerPageArticle,
    moveProducerPageArticle: mocks.moveProducerPageArticle,
  };
});

import {
  deleteArticleAction,
  moveArticleAction,
  saveArticleAction,
} from "./actions";

const member = { memberId: "member-1", accessToken: "access-1" };
const idle = { status: "idle" } as const;
const ARTICLE_ID = "40000000-0000-4000-8000-000000000001";
const LIST = "/producer/profile/articles";

function form(values: Record<string, string>): FormData {
  const formData = new FormData();
  for (const [key, value] of Object.entries(values)) {
    formData.set(key, value);
  }
  return formData;
}

const article = { photoPath: "a/photo.jpg", heading: "見出し", body: "本文" };

beforeEach(() => {
  for (const mock of Object.values(mocks)) {
    mock.mockReset();
  }
  mocks.getLoggedInMember.mockResolvedValue(member);
});

describe("saveArticleAction", () => {
  it("ログインしていないときは、何も保存せず、記事の一覧を開き直す", async () => {
    mocks.getLoggedInMember.mockResolvedValue(null);
    await expect(saveArticleAction(idle, form(article))).rejects.toThrow(
      `redirect:${LIST}`,
    );
    expect(mocks.createProducerPageArticle).not.toHaveBeenCalled();
    expect(mocks.updateProducerPageArticle).not.toHaveBeenCalled();
  });

  it("入力に誤りがあるときは、保存せず、誤りと入れた値を返す", async () => {
    const input = { ...article, photoPath: "", heading: "" };
    expect(await saveArticleAction(idle, form(input))).toEqual({
      status: "invalid",
      errors: { photoPath: "required", heading: "required" },
      failure: null,
      input,
    });
    expect(mocks.createProducerPageArticle).not.toHaveBeenCalled();
  });

  it("記事の id がないときは登録し、一覧へ移って結果を示す", async () => {
    mocks.createProducerPageArticle.mockResolvedValue("saved");
    await expect(
      saveArticleAction(idle, form({ ...article, articleId: "" })),
    ).rejects.toThrow(`redirect:${LIST}?result=created`);
    expect(mocks.createProducerPageArticle).toHaveBeenCalledWith(
      "access-1",
      article,
    );
    expect(mocks.updateProducerPageArticle).not.toHaveBeenCalled();
  });

  it("記事の id があるときは更新し、一覧へ移って結果を示す", async () => {
    mocks.updateProducerPageArticle.mockResolvedValue("saved");
    await expect(
      saveArticleAction(idle, form({ ...article, articleId: ARTICLE_ID })),
    ).rejects.toThrow(`redirect:${LIST}?result=updated`);
    expect(mocks.updateProducerPageArticle).toHaveBeenCalledWith(
      "access-1",
      ARTICLE_ID,
      article,
    );
    expect(mocks.createProducerPageArticle).not.toHaveBeenCalled();
  });

  it("森びとでないときは、記事の一覧を開き直す", async () => {
    mocks.createProducerPageArticle.mockResolvedValue("not_producer");
    await expect(saveArticleAction(idle, form(article))).rejects.toThrow(
      `redirect:${LIST}`,
    );
  });

  it("更新する記事がないときは、見つからないと示す", async () => {
    mocks.updateProducerPageArticle.mockResolvedValue("not_found");
    await expect(
      saveArticleAction(idle, form({ ...article, articleId: ARTICLE_ID })),
    ).rejects.toThrow("notFound");
  });

  it("画像が使えなくなっていたときは、画像の欄の誤りにして、入れた値を返す", async () => {
    mocks.createProducerPageArticle.mockResolvedValue("photo_missing");
    expect(await saveArticleAction(idle, form(article))).toEqual({
      status: "invalid",
      errors: { photoPath: "photo_missing" },
      failure: null,
      input: article,
    });
  });

  it.each([
    ["limit_reached", "limit_reached"],
    ["invalid", "rejected"],
  ])(
    "%s のときは、欄に結べない理由として、入れた値と一緒に返す",
    async (result, failure) => {
      mocks.createProducerPageArticle.mockResolvedValue(result);
      expect(await saveArticleAction(idle, form(article))).toEqual({
        status: "invalid",
        errors: {},
        failure,
        input: article,
      });
    },
  );
});

describe("deleteArticleAction", () => {
  it("ログインしていないときは、何も消さず、記事の一覧を開き直す", async () => {
    mocks.getLoggedInMember.mockResolvedValue(null);
    await expect(
      deleteArticleAction(form({ articleId: ARTICLE_ID })),
    ).rejects.toThrow(`redirect:${LIST}`);
    expect(mocks.deleteProducerPageArticle).not.toHaveBeenCalled();
  });

  it("削除したら、一覧へ移って結果を示す", async () => {
    mocks.deleteProducerPageArticle.mockResolvedValue("deleted");
    await expect(
      deleteArticleAction(form({ articleId: ARTICLE_ID })),
    ).rejects.toThrow(`redirect:${LIST}?result=deleted`);
    expect(mocks.deleteProducerPageArticle).toHaveBeenCalledWith(
      "access-1",
      ARTICLE_ID,
    );
  });

  it.each(["not_found", "not_producer"])(
    "%s のときは、結果を示さずに、一覧を開き直す",
    async (result) => {
      mocks.deleteProducerPageArticle.mockResolvedValue(result);
      const error = await deleteArticleAction(
        form({ articleId: ARTICLE_ID }),
      ).catch((cause: unknown) => cause);
      expect(error).toEqual(new Error(`redirect:${LIST}`));
    },
  );
});

describe("moveArticleAction", () => {
  const up = form({ articleId: ARTICLE_ID, position: "2", via: "up" });

  it("ログインしていないときは、何も変えず、記事の一覧を開き直す", async () => {
    mocks.getLoggedInMember.mockResolvedValue(null);
    await expect(moveArticleAction(idle, up)).rejects.toThrow(
      `redirect:${LIST}`,
    );
    expect(mocks.moveProducerPageArticle).not.toHaveBeenCalled();
  });

  it.each(["moved", "unchanged"])(
    "%s のときは、ページを移らずに一覧を読み直し、動かした記事と操作を返す",
    async (result) => {
      mocks.moveProducerPageArticle.mockResolvedValue(result);
      expect(await moveArticleAction(idle, up)).toMatchObject({
        status: result,
        articleId: ARTICLE_ID,
        via: "up",
      });
      expect(mocks.moveProducerPageArticle).toHaveBeenCalledWith(
        "access-1",
        ARTICLE_ID,
        2,
      );
      expect(mocks.refresh).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    ["down", "down"],
    ["drag", "drag"],
    ["", "drag"],
    ["other", "drag"],
  ])("操作の名前 %s は、%s として返す", async (sent, via) => {
    mocks.moveProducerPageArticle.mockResolvedValue("moved");
    expect(
      await moveArticleAction(
        idle,
        form({ articleId: ARTICLE_ID, position: "1", via: sent }),
      ),
    ).toMatchObject({ status: "moved", via });
  });

  it("数字でない位置は、そのままモジュールに渡し、モジュールが断る", async () => {
    mocks.moveProducerPageArticle.mockResolvedValue("invalid");
    expect(
      await moveArticleAction(
        idle,
        form({ articleId: ARTICLE_ID, position: "x", via: "drag" }),
      ),
    ).toMatchObject({ status: "missing" });
    expect(mocks.moveProducerPageArticle).toHaveBeenCalledWith(
      "access-1",
      ARTICLE_ID,
      Number.NaN,
    );
  });

  it.each(["not_found", "invalid"])(
    "%s のときは、一覧を読み直し、動かせなかったことを返す",
    async (result) => {
      mocks.moveProducerPageArticle.mockResolvedValue(result);
      expect(await moveArticleAction(idle, up)).toMatchObject({
        status: "missing",
        articleId: ARTICLE_ID,
      });
      expect(mocks.refresh).toHaveBeenCalledTimes(1);
    },
  );

  it("森びとでないときは、記事の一覧を開き直す", async () => {
    mocks.moveProducerPageArticle.mockResolvedValue("not_producer");
    await expect(moveArticleAction(idle, up)).rejects.toThrow(
      `redirect:${LIST}`,
    );
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});
