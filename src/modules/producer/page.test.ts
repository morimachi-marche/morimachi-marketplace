import { describe, expect, it, vi } from "vitest";

import {
  getProducerPage,
  getPublicProducerPage,
  missingForPublicPage,
  type PageInput,
  producerPageState,
  publishPage,
  savePage,
  saveShop,
  type ShopInput,
  unpublishPage,
  validatePage,
  validateShop,
} from "./page";

// 生産者のページの情報(Issue #365)。データベースを置き換えて、入力の確かめと、呼び出し方を確かめる。行ごとの決まりと、
// 書き込みの関数の確かめは、pgTAP のテスト(supabase/tests/database/producer_pages.test.sql)で行う。

const PRODUCER_ID = "30000000-0000-4000-8000-000000000001";
const ACCESS_TOKEN = "access-token";

const emptyPage: PageInput = {
  displayName: "",
  offerings: "",
  introduction: "",
  coverPhotoPath: "",
  profilePhotoPath: "",
};
const emptyShop: ShopInput = {
  shopAddress: "",
  businessHours: "",
  closedDays: "",
  instagram: "",
  line: "",
  x: "",
  facebook: "",
  website: "",
};

describe("validatePage", () => {
  it("前後の空白を外し、紹介文の中の改行は残す", () => {
    expect(
      validatePage({
        displayName: " 見本農園 ",
        offerings: " 野菜 ",
        introduction: "\n 野菜を育てています。\r\n卵も出します。\n",
        coverPhotoPath: "a/cover.jpg",
        profilePhotoPath: "a/profile.jpg",
      }),
    ).toEqual({
      ok: true,
      value: {
        displayName: "見本農園",
        offerings: "野菜",
        introduction: "野菜を育てています。\n卵も出します。",
        coverPhotoPath: "a/cover.jpg",
        profilePhotoPath: "a/profile.jpg",
      },
    });
  });

  it("空の項目は、空(null)にする", () => {
    expect(validatePage(emptyPage)).toEqual({
      ok: true,
      value: {
        displayName: null,
        offerings: null,
        introduction: null,
        coverPhotoPath: null,
        profilePhotoPath: null,
      },
    });
  });

  it("送るときに CRLF になった改行を、1文字と数える", () => {
    const line = "あ".repeat(999);
    expect(
      validatePage({ ...emptyPage, introduction: `${line}\r\n${line}い` }).ok,
    ).toBe(true);
    expect(
      validatePage({ ...emptyPage, introduction: `${line}\r\n${line}いう` }),
    ).toEqual({ ok: false, errors: { introduction: "too_long" } });
  });

  it("上限の長さちょうどは受け付け(サロゲートペアは1文字)、超えると断る", () => {
    const at = (extra: number) => ({
      ...emptyPage,
      displayName: "𠮷".repeat(50 + extra),
      offerings: "𠮷".repeat(30 + extra),
      introduction: "𠮷".repeat(2000 + extra),
    });
    expect(validatePage(at(0)).ok).toBe(true);
    expect(validatePage(at(1))).toEqual({
      ok: false,
      errors: {
        displayName: "too_long",
        offerings: "too_long",
        introduction: "too_long",
      },
    });
  });
});

describe("validateShop", () => {
  it("1行の欄の改行は空白に、リンクは URL に直す", () => {
    expect(
      validateShop({
        ...emptyShop,
        shopAddress: "森町1-1\n2階",
        instagram: "@mori",
      }),
    ).toEqual({
      ok: true,
      value: {
        shopAddress: "森町1-1 2階",
        businessHours: null,
        closedDays: null,
        instagram: "https://www.instagram.com/mori/",
        line: null,
        x: null,
        facebook: null,
        website: null,
      },
    });
  });

  it("長すぎる項目と、直せないリンクは、欄ごとに断る", () => {
    expect(
      validateShop({
        shopAddress: "あ".repeat(101),
        businessHours: "あ".repeat(101),
        closedDays: "あ".repeat(51),
        instagram: "http://www.instagram.com/a/",
        line: "kojin",
        x: "a-b",
        facebook: "mori",
        website: "javascript:alert(1)",
      }),
    ).toEqual({
      ok: false,
      errors: {
        shopAddress: "too_long",
        businessHours: "too_long",
        closedDays: "too_long",
        instagram: "instagram_invalid",
        line: "line_invalid",
        x: "x_invalid",
        facebook: "facebook_invalid",
        website: "website_invalid",
      },
    });
  });

  it("上限の長さちょうどは受け付ける", () => {
    expect(
      validateShop({
        ...emptyShop,
        shopAddress: "あ".repeat(100),
        businessHours: "あ".repeat(100),
        closedDays: "あ".repeat(50),
      }).ok,
    ).toBe(true);
  });
});

describe("missingForPublicPage", () => {
  const complete = {
    offerings: "野菜",
    introduction: "紹介",
    coverPhotoPath: "a/cover.jpg",
    profilePhotoPath: "a/profile.jpg",
  };

  it("5つがそろっていれば、足りない項目はない(FR-294)", () => {
    expect(missingForPublicPage("見本農園", complete)).toEqual([]);
  });

  it("足りない項目を、画面の欄の順に返す", () => {
    expect(
      missingForPublicPage(null, {
        offerings: null,
        introduction: null,
        coverPhotoPath: null,
        profilePhotoPath: null,
      }),
    ).toEqual([
      "displayName",
      "offerings",
      "coverPhotoPath",
      "profilePhotoPath",
      "introduction",
    ]);
    expect(
      missingForPublicPage("見本農園", { ...complete, coverPhotoPath: null }),
    ).toEqual(["coverPhotoPath"]);
    expect(
      missingForPublicPage("見本農園", { ...complete, profilePhotoPath: null }),
    ).toEqual(["profilePhotoPath"]);
  });
});

type Result = { data: unknown; error: unknown };

function fakeClient(result: Result) {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    maybeSingle: vi.fn(async () => result),
  };
  const from = vi.fn(() => query);
  const rpc = vi.fn(async () => result);
  const create = vi.fn(() => ({ from, rpc }));
  const deps = {
    createUserClient: create,
    createPublicClient: create,
  } as unknown as Parameters<typeof getProducerPage>[0] &
    Parameters<typeof getPublicProducerPage>[0];
  return { deps, create, from, query, rpc };
}

describe("producerPageState", () => {
  const publishedAt = "2026-12-24T03:00:00+00:00";

  it("森びとが公開し、管理者が公開停止にしていなければ、公開している", () => {
    expect(producerPageState({ publishedAt, hiddenAt: null })).toBe("public");
  });

  it("森びとが公開していなければ、準備中である", () => {
    expect(producerPageState({ publishedAt: null, hiddenAt: null })).toBe(
      "preparing",
    );
  });

  it("管理者が公開停止にしたページは、森びとが公開していても、していなくても、公開停止である", () => {
    const hiddenAt = "2026-12-23T03:00:00+00:00";
    expect(producerPageState({ publishedAt, hiddenAt })).toBe("hidden");
    expect(producerPageState({ publishedAt: null, hiddenAt })).toBe("hidden");
  });
});

describe("ページの情報の読み取り", () => {
  const row = {
    introduction: "紹介",
    offerings: "野菜",
    cover_photo_path: "a/cover.jpg",
    profile_photo_path: null,
    shop_address: "森町1-1",
    business_hours: null,
    closed_days: "水曜日",
    instagram_url: "https://www.instagram.com/mori/",
    line_url: null,
    x_url: null,
    facebook_url: null,
    website_url: null,
    hidden_at: null,
    published_at: "2026-12-24T03:00:00+00:00",
  };
  const page = {
    introduction: "紹介",
    offerings: "野菜",
    coverPhotoPath: "a/cover.jpg",
    profilePhotoPath: null,
    shopAddress: "森町1-1",
    businessHours: null,
    closedDays: "水曜日",
    links: {
      instagram: "https://www.instagram.com/mori/",
      line: null,
      x: null,
      facebook: null,
      website: null,
    },
    hiddenAt: null,
    publishedAt: "2026-12-24T03:00:00+00:00",
  };

  it("管理者が公開停止にした日時を、そのまま返す(FR-300)", async () => {
    const fake = fakeClient({
      data: { ...row, hidden_at: "2026-12-23T03:00:00+00:00" },
      error: null,
    });
    expect(await getProducerPage(fake.deps, ACCESS_TOKEN, PRODUCER_ID)).toEqual(
      { ...page, hiddenAt: "2026-12-23T03:00:00+00:00" },
    );
  });

  it("その人のアクセストークンで、その生産者の行を読む", async () => {
    const fake = fakeClient({ data: row, error: null });
    expect(await getProducerPage(fake.deps, ACCESS_TOKEN, PRODUCER_ID)).toEqual(
      page,
    );
    expect(fake.create).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(fake.from).toHaveBeenCalledWith("producer_pages");
    expect(fake.query.eq).toHaveBeenCalledWith("producer_id", PRODUCER_ID);
  });

  it("公開のページは、ログインしていない人の立場で読む", async () => {
    const fake = fakeClient({ data: row, error: null });
    expect(await getPublicProducerPage(fake.deps, PRODUCER_ID)).toEqual(page);
    expect(fake.create).toHaveBeenCalledWith();
  });

  it("読めないページ(準備中、役割が外れた生産者)には、null を返す", async () => {
    const fake = fakeClient({ data: null, error: null });
    expect(await getPublicProducerPage(fake.deps, PRODUCER_ID)).toBeNull();
  });

  it("生産者の id の形でない値は、データベースを呼ばずに null を返す", async () => {
    const fake = fakeClient({ data: row, error: null });
    expect(await getPublicProducerPage(fake.deps, "abc")).toBeNull();
    expect(fake.create).not.toHaveBeenCalled();
  });

  it("読み取りの誤りは、そのまま投げる", async () => {
    const error = new Error("db");
    const fake = fakeClient({ data: null, error });
    await expect(getPublicProducerPage(fake.deps, PRODUCER_ID)).rejects.toBe(
      error,
    );
  });
});

describe("ページの情報の保存", () => {
  const pageValue = {
    displayName: "見本農園",
    offerings: "野菜",
    introduction: "紹介",
    coverPhotoPath: "a/cover.jpg",
    profilePhotoPath: null,
  };

  it("ページに載せることは、その人のアクセストークンで保存し、空の項目は渡さない", async () => {
    const fake = fakeClient({ data: "saved", error: null });
    expect(await savePage(fake.deps, ACCESS_TOKEN, pageValue)).toBe("saved");
    expect(fake.create).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(fake.rpc).toHaveBeenCalledWith("producer_save_page_content", {
      p_display_name: "見本農園",
      p_offerings: "野菜",
      p_introduction: "紹介",
      p_cover_photo_path: "a/cover.jpg",
      p_profile_photo_path: undefined,
    });
  });

  it("店の情報は、欄ごとの引数で渡す", async () => {
    const fake = fakeClient({ data: "saved", error: null });
    const value = {
      shopAddress: "住所",
      businessHours: "時間",
      closedDays: "休み",
      instagram: "i",
      line: "l",
      x: "x",
      facebook: "f",
      website: null,
    };
    expect(await saveShop(fake.deps, ACCESS_TOKEN, value)).toBe("saved");
    expect(fake.rpc).toHaveBeenCalledWith("producer_save_shop", {
      p_shop_address: "住所",
      p_business_hours: "時間",
      p_closed_days: "休み",
      p_instagram_url: "i",
      p_line_url: "l",
      p_x_url: "x",
      p_facebook_url: "f",
      p_website_url: undefined,
    });
  });

  it.each([
    "invalid",
    "cover_photo_missing",
    "profile_photo_missing",
    "public_field_required",
    "not_producer",
  ])("データベースの関数の %s を、そのまま返す", async (status) => {
    const fake = fakeClient({ data: status, error: null });
    expect(await savePage(fake.deps, ACCESS_TOKEN, pageValue)).toBe(status);
  });

  it("知らない結果と、呼び出しの誤りは、投げる", async () => {
    await expect(
      savePage(
        fakeClient({ data: "unknown", error: null }).deps,
        ACCESS_TOKEN,
        pageValue,
      ),
    ).rejects.toThrow("ページの情報の保存の結果が正しくありません");
    const error = new Error("db");
    const failed = fakeClient({ data: null, error });
    await expect(savePage(failed.deps, ACCESS_TOKEN, pageValue)).rejects.toBe(
      error,
    );
    await expect(
      saveShop(failed.deps, ACCESS_TOKEN, {
        ...emptyShop,
      }),
    ).rejects.toBe(error);
  });
});

describe("ページの公開と、準備中に戻す操作", () => {
  it("その人のアクセストークンで、引数なしで公開の関数を呼ぶ(だれのページかは、データベースが決める)", async () => {
    const fake = fakeClient({
      data: { status: "published", missing_fields: [] },
      error: null,
    });
    expect(await publishPage(fake.deps, ACCESS_TOKEN)).toEqual({
      status: "published",
    });
    expect(fake.create).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(fake.rpc).toHaveBeenCalledWith("producer_publish_page");
  });

  it.each(["already_public", "hidden", "not_producer"] as const)(
    "公開の関数の %s を、そのまま返す",
    async (status) => {
      const fake = fakeClient({
        data: { status, missing_fields: [] },
        error: null,
      });
      expect(await publishPage(fake.deps, ACCESS_TOKEN)).toEqual({ status });
    },
  );

  it("項目が足りないときは、足りない項目を、画面の欄の名前に直して返す", async () => {
    const fake = fakeClient({
      data: {
        status: "missing",
        missing_fields: ["display_name", "cover_photo", "profile_photo"],
      },
      error: null,
    });
    expect(await publishPage(fake.deps, ACCESS_TOKEN)).toEqual({
      status: "missing",
      missing: ["displayName", "coverPhotoPath", "profilePhotoPath"],
    });
  });

  it("その人のアクセストークンで、引数なしで準備中に戻す関数を呼ぶ", async () => {
    const fake = fakeClient({ data: "unpublished", error: null });
    expect(await unpublishPage(fake.deps, ACCESS_TOKEN)).toBe("unpublished");
    expect(fake.create).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(fake.rpc).toHaveBeenCalledWith("producer_unpublish_page");
  });

  it.each(["not_public", "hidden", "not_producer"] as const)(
    "準備中に戻す関数の %s を、そのまま返す",
    async (status) => {
      const fake = fakeClient({ data: status, error: null });
      expect(await unpublishPage(fake.deps, ACCESS_TOKEN)).toBe(status);
    },
  );

  it("知らない結果と、呼び出しの誤りは、投げる", async () => {
    await expect(
      publishPage(
        fakeClient({ data: { status: "unknown" }, error: null }).deps,
        ACCESS_TOKEN,
      ),
    ).rejects.toThrow("ページの公開の結果が正しくありません");
    await expect(
      unpublishPage(
        fakeClient({ data: "unknown", error: null }).deps,
        ACCESS_TOKEN,
      ),
    ).rejects.toThrow("ページを準備中に戻した結果が正しくありません");
    const error = new Error("db");
    const failed = fakeClient({ data: null, error });
    await expect(publishPage(failed.deps, ACCESS_TOKEN)).rejects.toBe(error);
    await expect(unpublishPage(failed.deps, ACCESS_TOKEN)).rejects.toBe(error);
  });
});
