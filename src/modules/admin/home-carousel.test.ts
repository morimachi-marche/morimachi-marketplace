import { describe, expect, it, vi } from "vitest";

import type { SignedInAccount } from "@/modules/account";

import { createHomeCarouselSlide as insertHomeCarouselSlide } from "../../../tests/support/home-carousel-fixtures";
import { createTestAnonClient } from "../../../tests/support/supabase";
import {
  createHomeCarouselPhotoUpload,
  createHomeCarouselSlide,
  deleteHomeCarouselSlide,
  getHomeCarouselSlide,
  HOME_CAROUSEL_HEADING_MAX_LENGTH,
  HOME_CAROUSEL_LINK_MAX_LENGTH,
  HOME_CAROUSEL_NOTE_MAX_LENGTH,
  HOME_CAROUSEL_PHOTO_BUCKET,
  type HomeCarouselDeps,
  homeCarouselPhotoUrl,
  listHomeCarouselSlides,
  listPublicHomeCarouselSlides,
  moveHomeCarouselSlide,
  normalizeHomeCarouselInput,
  normalizeHomeCarouselLink,
  updateHomeCarouselSlide,
} from "./home-carousel";

// トップページのカルーセル(Issue #448)のサーバーの処理を確かめる。
// データベースを置き換え、入力の確かめ、データベースの関数に渡す値、関数が返した結果を画面に返す結果へ分ける処理を、1つずつ確かめる。
// データベースの関数が、実際にその結果を返すこと(管理者だけが書けること、上限、並ぶ順、画像がファイルの保存にあることの確かめ)は、
// pgTAP のテスト(supabase/tests/database/home_carousel.test.sql)で確かめている。ログインしていない人の立場で、実際に同じ結果になることは、
// ローカルの Supabase で確かめる。

const SLIDE_ID = "72000000-0000-4000-8000-000000000001";
const PHOTO_PATH = "50000000-0000-4000-8000-000000000001.jpg";
const ACCESS_TOKEN = "access-token";
const SITE_URL = "https://www.example.com";

const admin: SignedInAccount = {
  sessionId: "10000000-0000-4000-8000-0000000000b1",
  authUserId: "00000000-0000-4000-8000-0000000000b1",
  email: "staff@example.com",
  emailKey: "\\x00",
  accountKind: "admin",
};
const member: SignedInAccount = { ...admin, accountKind: "member" };
const session = {
  p_session_id: admin.sessionId,
  p_auth_user_id: admin.authUserId,
};
const input = {
  photoPath: PHOTO_PATH,
  heading: " 朝どれのとうもろこし ",
  note: " 畑から、その日のうちに発送します ",
  link: " /products ",
};
const saved = {
  p_photo_path: PHOTO_PATH,
  p_heading: "朝どれのとうもろこし",
  p_note: "畑から、その日のうちに発送します",
  p_link_path: "/products",
};

type Result = { data: unknown; error: unknown };

// 書き込みの確かめに使う。db は、シークレットキーで呼ぶデータベースの関数の結果。渡さないときに関数が呼ばれたら、誤りにする。
function writeDeps(options: { account?: SignedInAccount | null; db?: Result }) {
  const rpc = vi.fn(async (name: string) => {
    if (!options.db) {
      throw new Error(`置き換えていない関数が呼ばれた: ${name}`);
    }
    return options.db;
  });
  const deps = {
    db: { rpc },
    getSignedInAccount: vi.fn(async () =>
      options.account === undefined ? admin : options.account,
    ),
    siteUrl: SITE_URL,
  } as unknown as HomeCarouselDeps;
  return { deps, rpc };
}

describe("normalizeHomeCarouselLink", () => {
  it("「/」で始まる道は、そのまま返す。前後の空白は除く", () => {
    expect(normalizeHomeCarouselLink(" /products ", SITE_URL)).toBe(
      "/products",
    );
    expect(
      normalizeHomeCarouselLink("/sections/abc?x=1&y=%E3%81%82#top", SITE_URL),
    ).toBe("/sections/abc?x=1&y=%E3%81%82#top");
  });

  it("このサイトの URL は、道だけを取り出す。問い合わせの部分と # の部分は、残す", () => {
    expect(
      normalizeHomeCarouselLink(
        "https://www.example.com/producers/abc?from=top#shop",
        SITE_URL,
      ),
    ).toBe("/producers/abc?from=top#shop");
    expect(
      normalizeHomeCarouselLink("HTTPS://WWW.EXAMPLE.COM/products", SITE_URL),
    ).toBe("/products");
  });

  it.each([
    ["ほかのサイトの URL", "https://example.org/products"],
    ["名前の似た、ほかのサイトの URL", "https://www.example.com.evil.test/a"],
    [
      "ほかのサイトを、利用者の名前の形で隠した URL",
      "https://www.example.com@evil.test/a",
    ],
    ["http の、このサイトと同じ名前の URL", "http://www.example.com/products"],
    ["ポートの違う URL", "https://www.example.com:8443/products"],
    ["「//」で始まる値", "//evil.test/a"],
    ["「\\」を含む値", "/\\evil.test"],
    ["途中に「\\」を含む値", "/a\\b"],
    ["空白を含む値", "/a b"],
    ["改行を含む値", "/a\nb"],
    ["「/」で始まらない値", "products"],
    ["javascript: の値", "javascript:alert(1)"],
    ["空の値", "  "],
    ["トップページ(移る先にならない)", "/"],
    ["このサイトの、トップページの URL", "https://www.example.com/"],
    ["URL として読めない値", "https://"],
  ])("%sは、受け付けない", (_, link) => {
    expect(normalizeHomeCarouselLink(link, SITE_URL)).toBe(null);
  });

  it("200文字までの道を通し、201文字は受け付けない", () => {
    const path = `/${"a".repeat(HOME_CAROUSEL_LINK_MAX_LENGTH - 1)}`;
    expect(normalizeHomeCarouselLink(path, SITE_URL)).toBe(path);
    expect(normalizeHomeCarouselLink(`${path}a`, SITE_URL)).toBe(null);
  });
});

describe("normalizeHomeCarouselInput", () => {
  it("前後の空白を除いた、見出し、一言、移る先を返す。一言は、空でもよい", () => {
    expect(normalizeHomeCarouselInput(input, SITE_URL)).toEqual({
      ok: true,
      photoPath: PHOTO_PATH,
      heading: saved.p_heading,
      note: saved.p_note,
      linkPath: "/products",
    });
    expect(
      normalizeHomeCarouselInput({ ...input, note: "  " }, SITE_URL),
    ).toMatchObject({ ok: true, note: "" });
  });

  it("見出しは20文字まで、一言は30文字までを通す。文字の数は、コードポイントで数える", () => {
    const heading = "𠮷".repeat(HOME_CAROUSEL_HEADING_MAX_LENGTH);
    const note = "𠮷".repeat(HOME_CAROUSEL_NOTE_MAX_LENGTH);
    expect(
      normalizeHomeCarouselInput({ ...input, heading, note }, SITE_URL),
    ).toMatchObject({ ok: true, heading, note });
  });

  it("誤りのある欄を、すべて返す", () => {
    expect(
      normalizeHomeCarouselInput(
        {
          photoPath: "",
          heading: "あ".repeat(HOME_CAROUSEL_HEADING_MAX_LENGTH + 1),
          note: "あ".repeat(HOME_CAROUSEL_NOTE_MAX_LENGTH + 1),
          link: "https://example.org/",
        },
        SITE_URL,
      ),
    ).toEqual({
      ok: false,
      fields: ["photoPath", "heading", "note", "linkPath"],
    });
  });

  it.each([
    ["空の見出し", { heading: "  " }, "heading"],
    ["改行のある見出し", { heading: "見出\nし" }, "heading"],
    ["改行のある一言", { note: "一\r言" }, "note"],
    ["決まった形でない画像の場所", { photoPath: "photo.html" }, "photoPath"],
    [
      "フォルダーの下の画像の場所",
      { photoPath: `a/${PHOTO_PATH}` },
      "photoPath",
    ],
    ["空の移る先", { link: "" }, "linkPath"],
  ])("%sは、その欄の誤りにする", (_, change, field) => {
    expect(
      normalizeHomeCarouselInput({ ...input, ...change }, SITE_URL),
    ).toEqual({ ok: false, fields: [field] });
  });
});

describe("createHomeCarouselSlide", () => {
  it("整えた値を、管理者のセッションとともに、データベースの関数に渡し、登録した画像の id を返す", async () => {
    const { deps, rpc } = writeDeps({
      db: { data: { status: "saved", slide_id: SLIDE_ID }, error: null },
    });

    expect(await createHomeCarouselSlide(deps, ACCESS_TOKEN, input)).toEqual({
      status: "saved",
      slideId: SLIDE_ID,
    });
    expect(deps.getSignedInAccount).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(rpc).toHaveBeenCalledWith("admin_create_home_carousel_slide", {
      ...session,
      ...saved,
    });
  });

  it("このサイトの URL で入れた移る先は、道に直して渡す", async () => {
    const { deps, rpc } = writeDeps({
      db: { data: { status: "saved", slide_id: SLIDE_ID }, error: null },
    });

    await createHomeCarouselSlide(deps, ACCESS_TOKEN, {
      ...input,
      link: `${SITE_URL}/producers/abc`,
    });

    expect(rpc).toHaveBeenCalledWith(
      "admin_create_home_carousel_slide",
      expect.objectContaining({ p_link_path: "/producers/abc" }),
    );
  });

  it.each([
    ["ログインしていない人", null],
    ["会員", member],
  ])("%sは、登録できず、データベースの関数を呼ばない", async (_, account) => {
    const { deps, rpc } = writeDeps({ account });

    expect(await createHomeCarouselSlide(deps, ACCESS_TOKEN, input)).toEqual({
      status: "not_signed_in",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("入力の形が違うときは、誤りのある欄を返し、データベースの関数を呼ばない", async () => {
    const { deps, rpc } = writeDeps({});

    expect(
      await createHomeCarouselSlide(deps, ACCESS_TOKEN, {
        ...input,
        heading: "",
        link: "https://example.org/",
      }),
    ).toEqual({ status: "invalid", fields: ["heading", "linkPath"] });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["rejected", { status: "not_signed_in" }],
    ["invalid", { status: "invalid", fields: [] }],
    ["photo_missing", { status: "photo_missing" }],
    ["limit_reached", { status: "limit_reached" }],
  ])("データベースの関数が %s を返したときの結果", async (status, result) => {
    const { deps } = writeDeps({
      db: { data: { status, slide_id: null }, error: null },
    });

    expect(await createHomeCarouselSlide(deps, ACCESS_TOKEN, input)).toEqual(
      result,
    );
  });

  it("決めていない結果、id のない saved、データベースの誤りは、誤りにする", async () => {
    await expect(
      createHomeCarouselSlide(
        writeDeps({
          db: { data: { status: "unknown", slide_id: null }, error: null },
        }).deps,
        ACCESS_TOKEN,
        input,
      ),
    ).rejects.toThrow("結果が分かりません");
    await expect(
      createHomeCarouselSlide(
        writeDeps({
          db: { data: { status: "saved", slide_id: null }, error: null },
        }).deps,
        ACCESS_TOKEN,
        input,
      ),
    ).rejects.toThrow("id が返りませんでした");
    const failure = new Error("接続できない");
    await expect(
      createHomeCarouselSlide(
        writeDeps({ db: { data: null, error: failure } }).deps,
        ACCESS_TOKEN,
        input,
      ),
    ).rejects.toBe(failure);
  });
});

describe("updateHomeCarouselSlide", () => {
  it("整えた値と、画像の id を、データベースの関数に渡す", async () => {
    const { deps, rpc } = writeDeps({ db: { data: "saved", error: null } });

    expect(
      await updateHomeCarouselSlide(deps, ACCESS_TOKEN, SLIDE_ID, input),
    ).toEqual({ status: "saved" });
    expect(rpc).toHaveBeenCalledWith("admin_update_home_carousel_slide", {
      ...session,
      p_slide_id: SLIDE_ID,
      ...saved,
    });
  });

  it("会員は、変更できない", async () => {
    const { deps, rpc } = writeDeps({ account: member });

    expect(
      await updateHomeCarouselSlide(deps, ACCESS_TOKEN, SLIDE_ID, input),
    ).toEqual({ status: "not_signed_in" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("入力の形が違うときは、誤りのある欄を返す。id の形が違うときは、見つからないとする。どちらも、データベースの関数を呼ばない", async () => {
    const { deps, rpc } = writeDeps({});

    expect(
      await updateHomeCarouselSlide(deps, ACCESS_TOKEN, SLIDE_ID, {
        ...input,
        note: "あ".repeat(HOME_CAROUSEL_NOTE_MAX_LENGTH + 1),
      }),
    ).toEqual({ status: "invalid", fields: ["note"] });
    expect(
      await updateHomeCarouselSlide(deps, ACCESS_TOKEN, "not-a-uuid", input),
    ).toEqual({ status: "not_found" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["rejected", { status: "not_signed_in" }],
    ["invalid", { status: "invalid", fields: [] }],
    ["photo_missing", { status: "photo_missing" }],
    ["not_found", { status: "not_found" }],
  ])("データベースの関数が %s を返したときの結果", async (data, result) => {
    const { deps } = writeDeps({ db: { data, error: null } });

    expect(
      await updateHomeCarouselSlide(deps, ACCESS_TOKEN, SLIDE_ID, input),
    ).toEqual(result);
  });
});

describe("deleteHomeCarouselSlide", () => {
  it("画像の id を、管理者のセッションとともに、データベースの関数に渡す", async () => {
    const { deps, rpc } = writeDeps({ db: { data: "deleted", error: null } });

    expect(await deleteHomeCarouselSlide(deps, ACCESS_TOKEN, SLIDE_ID)).toEqual(
      { status: "deleted" },
    );
    expect(rpc).toHaveBeenCalledWith("admin_delete_home_carousel_slide", {
      ...session,
      p_slide_id: SLIDE_ID,
    });
  });

  it("会員は、削除できない。id の形が違うときは、見つからないとする。どちらも、データベースの関数を呼ばない", async () => {
    const asMember = writeDeps({ account: member });
    expect(
      await deleteHomeCarouselSlide(asMember.deps, ACCESS_TOKEN, SLIDE_ID),
    ).toEqual({ status: "not_signed_in" });
    const asAdmin = writeDeps({});
    expect(
      await deleteHomeCarouselSlide(asAdmin.deps, ACCESS_TOKEN, "x"),
    ).toEqual({ status: "not_found" });
    expect(asMember.rpc).not.toHaveBeenCalled();
    expect(asAdmin.rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["rejected", "not_signed_in"],
    ["not_found", "not_found"],
  ])("データベースの関数が %s を返したときの結果", async (data, status) => {
    const { deps } = writeDeps({ db: { data, error: null } });

    expect(await deleteHomeCarouselSlide(deps, ACCESS_TOKEN, SLIDE_ID)).toEqual(
      { status },
    );
  });
});

describe("moveHomeCarouselSlide", () => {
  it("画像の id と位置を、データベースの関数に渡す", async () => {
    const { deps, rpc } = writeDeps({ db: { data: "moved", error: null } });

    expect(
      await moveHomeCarouselSlide(deps, ACCESS_TOKEN, SLIDE_ID, 3),
    ).toEqual({ status: "moved" });
    expect(rpc).toHaveBeenCalledWith("admin_move_home_carousel_slide", {
      ...session,
      p_slide_id: SLIDE_ID,
      p_position: 3,
    });
  });

  it.each([0, -1, 1.5, Number.NaN])(
    "位置が %s のときは、動かさず、データベースの関数を呼ばない",
    async (position) => {
      const { deps, rpc } = writeDeps({});

      expect(
        await moveHomeCarouselSlide(deps, ACCESS_TOKEN, SLIDE_ID, position),
      ).toEqual({ status: "invalid" });
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it("会員は、動かせない。id の形が違うときは、見つからないとする", async () => {
    expect(
      await moveHomeCarouselSlide(
        writeDeps({ account: member }).deps,
        ACCESS_TOKEN,
        SLIDE_ID,
        1,
      ),
    ).toEqual({ status: "not_signed_in" });
    expect(
      await moveHomeCarouselSlide(writeDeps({}).deps, ACCESS_TOKEN, "x", 1),
    ).toEqual({ status: "not_found" });
  });

  it.each([
    ["rejected", "not_signed_in"],
    ["unchanged", "unchanged"],
    ["invalid", "invalid"],
    ["not_found", "not_found"],
  ])("データベースの関数が %s を返したときの結果", async (data, status) => {
    const { deps } = writeDeps({ db: { data, error: null } });

    expect(
      await moveHomeCarouselSlide(deps, ACCESS_TOKEN, SLIDE_ID, 1),
    ).toEqual({ status });
  });
});

describe("createHomeCarouselPhotoUpload", () => {
  function uploadDeps(options: {
    account?: SignedInAccount | null;
    result?: Result;
  }) {
    const createSignedUploadUrl = vi.fn(
      async () =>
        options.result ?? {
          data: { signedUrl: "https://storage.test/upload?token=t" },
          error: null,
        },
    );
    const from = vi.fn(() => ({ createSignedUploadUrl }));
    const createUserClient = vi.fn(() => ({ storage: { from } }));
    return {
      deps: {
        createUserClient,
        getSignedInAccount: vi.fn(async () =>
          options.account === undefined ? admin : options.account,
        ),
      } as unknown as Parameters<typeof createHomeCarouselPhotoUpload>[0],
      createUserClient,
      from,
      createSignedUploadUrl,
    };
  }

  it("管理者のログインの状態で、カルーセルの置き場所の、推測できない名前の場所に送る URL を出す", async () => {
    const { deps, createUserClient, from, createSignedUploadUrl } = uploadDeps(
      {},
    );

    const upload = await createHomeCarouselPhotoUpload(deps, ACCESS_TOKEN);

    expect(upload?.uploadUrl).toBe("https://storage.test/upload?token=t");
    expect(upload?.path).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$/,
    );
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(from).toHaveBeenCalledWith(HOME_CAROUSEL_PHOTO_BUCKET);
    expect(createSignedUploadUrl).toHaveBeenCalledWith(upload?.path);
  });

  it("出すたびに、違う場所にする", async () => {
    const { deps } = uploadDeps({});

    const first = await createHomeCarouselPhotoUpload(deps, ACCESS_TOKEN);
    const second = await createHomeCarouselPhotoUpload(deps, ACCESS_TOKEN);

    expect(first?.path).not.toBe(second?.path);
  });

  it.each([
    ["ログインしていない人", null],
    ["会員", member],
  ])("%sには、送る URL を出さない", async (_, account) => {
    const { deps, createUserClient } = uploadDeps({ account });

    expect(await createHomeCarouselPhotoUpload(deps, ACCESS_TOKEN)).toBe(null);
    expect(createUserClient).not.toHaveBeenCalled();
  });

  it("ファイルの保存が断ったときは、誤りにする", async () => {
    const failure = new Error("断られた");
    const { deps } = uploadDeps({ result: { data: null, error: failure } });

    await expect(
      createHomeCarouselPhotoUpload(deps, ACCESS_TOKEN),
    ).rejects.toBe(failure);
  });
});

describe("homeCarouselPhotoUrl", () => {
  it("カルーセルの置き場所の、公開の URL を返す", () => {
    expect(homeCarouselPhotoUrl("https://db.example.com", PHOTO_PATH)).toBe(
      `https://db.example.com/storage/v1/object/public/home-carousel-photos/${PHOTO_PATH}`,
    );
  });
});

describe("カルーセルの画像の読み取り", () => {
  const rows = [
    {
      id: SLIDE_ID,
      photo_path: PHOTO_PATH,
      heading: "見出し",
      note: "",
      link_path: "/products",
    },
  ];
  const slide = {
    slideId: SLIDE_ID,
    photoPath: PHOTO_PATH,
    heading: "見出し",
    note: "",
    linkPath: "/products",
  };

  function tableDeps(result: Result) {
    const order = vi.fn(async () => result);
    const select = vi.fn(() => ({ order }));
    const from = vi.fn(() => ({ select }));
    const createUserClient = vi.fn(() => ({ from }));
    return {
      deps: { createUserClient } as unknown as HomeCarouselDeps,
      createUserClient,
      from,
      order,
    };
  }

  it("管理者の画面の一覧は、その人のログインの状態で表を読み、並ぶ順に返す", async () => {
    const { deps, createUserClient, from, order } = tableDeps({
      data: rows,
      error: null,
    });

    expect(await listHomeCarouselSlides(deps, ACCESS_TOKEN)).toEqual([slide]);
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(from).toHaveBeenCalledWith("home_carousel_slides");
    expect(order).toHaveBeenCalledWith("sort_order");
  });

  it("管理者の画面の1枚は、id で探す。大文字で書かれた id でも見つける。記録にない id と、形の違う id は null", async () => {
    const { deps, createUserClient } = tableDeps({ data: rows, error: null });

    expect(await getHomeCarouselSlide(deps, ACCESS_TOKEN, SLIDE_ID)).toEqual(
      slide,
    );
    expect(
      await getHomeCarouselSlide(deps, ACCESS_TOKEN, SLIDE_ID.toUpperCase()),
    ).toEqual(slide);
    expect(
      await getHomeCarouselSlide(
        deps,
        ACCESS_TOKEN,
        "72000000-0000-4000-8000-000000000009",
      ),
    ).toBe(null);
    createUserClient.mockClear();
    expect(await getHomeCarouselSlide(deps, ACCESS_TOKEN, "x")).toBe(null);
    expect(createUserClient).not.toHaveBeenCalled();
  });

  it("トップページの読み取りは、ログインしていない人の立場で、読み取りの関数を呼ぶ", async () => {
    const rpc = vi.fn(async () => ({
      data: [
        {
          slide_id: SLIDE_ID,
          photo_path: PHOTO_PATH,
          heading: "見出し",
          note: "",
          link_path: "/products",
        },
      ],
      error: null,
    }));
    const deps = {
      createPublicClient: () => ({ rpc }),
    } as unknown as HomeCarouselDeps;

    expect(await listPublicHomeCarouselSlides(deps)).toEqual([slide]);
    expect(rpc).toHaveBeenCalledWith("admin_list_home_carousel_slides_public");
  });

  it("データベースの誤りは、誤りにする", async () => {
    const failure = new Error("接続できない");
    await expect(
      listHomeCarouselSlides(
        tableDeps({ data: null, error: failure }).deps,
        ACCESS_TOKEN,
      ),
    ).rejects.toBe(failure);
    await expect(
      listPublicHomeCarouselSlides({
        createPublicClient: () => ({
          rpc: async () => ({ data: null, error: failure }),
        }),
      } as unknown as HomeCarouselDeps),
    ).rejects.toBe(failure);
  });
});

describe("ローカルの Supabase での、トップページのカルーセル", () => {
  const deps = {
    createPublicClient: () =>
      createTestAnonClient() as ReturnType<
        HomeCarouselDeps["createPublicClient"]
      >,
  };

  it("ログインしていない人は、カルーセルの画像を、管理者が決めた順に読む", async () => {
    // ほかのテストの画像と見分けるため、このテストの画像だけを見る。順は、大きい値を、後ろにする。
    const later = await insertHomeCarouselSlide({
      heading: "あとの画像",
      note: "一言",
      linkPath: "/producers",
      sortOrder: 2_000_000_002,
    });
    const earlier = await insertHomeCarouselSlide({
      heading: "先の画像",
      sortOrder: 2_000_000_001,
    });

    const slides = (await listPublicHomeCarouselSlides(deps)).filter((slide) =>
      [later.slideId, earlier.slideId].includes(slide.slideId),
    );

    expect(slides).toEqual([
      {
        slideId: earlier.slideId,
        photoPath: earlier.photoPath,
        heading: "先の画像",
        note: "",
        linkPath: "/products",
      },
      {
        slideId: later.slideId,
        photoPath: later.photoPath,
        heading: "あとの画像",
        note: "一言",
        linkPath: "/producers",
      },
    ]);
  });

  it("ログインしていない人は、カルーセルの表を、直接は読めず、書き込みの関数も呼べない(AUTH-039)", async () => {
    await insertHomeCarouselSlide({ heading: "読めない画像" });

    const anon = createTestAnonClient();
    const slides = await anon.from("home_carousel_slides").select("id");
    const created = await anon.rpc("admin_create_home_carousel_slide", {
      p_session_id: admin.sessionId,
      p_auth_user_id: admin.authUserId,
      p_photo_path: PHOTO_PATH,
      p_heading: "見出し",
      p_note: "",
      p_link_path: "/products",
    });

    expect(slides.data ?? []).toEqual([]);
    expect(slides.error).not.toBe(null);
    expect(created.error).not.toBe(null);
  });
});
