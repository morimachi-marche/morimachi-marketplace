import { describe, expect, it, vi } from "vitest";

import type { SignedInAccount } from "@/modules/account";

import { createHomeSection as insertHomeSection } from "../../../tests/support/home-section-fixtures";
import {
  createProducer,
  setProducerPage,
} from "../../../tests/support/producer-fixtures";
import { createProduct } from "../../../tests/support/product-fixtures";
import {
  createTestAnonClient,
  createTestSupabase,
  openTestDatabase,
} from "../../../tests/support/supabase";
import { toPublicProductSummary } from "../product/public-products";
import {
  addHomeSectionItem,
  createHomeSection,
  deleteHomeSection,
  getHomeSection,
  getPublicHomeSection,
  HOME_SECTION_HEADING_MAX_LENGTH,
  HOME_SECTION_NOTE_MAX_LENGTH,
  type HomeSectionDeps,
  listHomeSections,
  listPublicHomeSections,
  moveHomeSection,
  moveHomeSectionItem,
  normalizeHomeSectionText,
  removeHomeSectionItem,
  updateHomeSection,
} from "./home-sections";

// トップページのセクション(Issue #436)のサーバーの処理を確かめる。
// データベースを置き換え、入力の確かめ、データベースの関数に渡す値、関数が返した結果を画面に返す結果へ分ける処理を、1つずつ確かめる。
// データベースの関数が、実際にその結果を返すこと(管理者だけが書けること、上限、並ぶ順、出してよいものだけを返すこと)は、
// pgTAP のテスト(supabase/tests/database/home_sections.test.sql)で確かめている。ログインしていない人の立場で、実際に同じ結果になることは、
// ローカルの Supabase で確かめる。

const SECTION_ID = "70000000-0000-4000-8000-000000000001";
const OTHER_SECTION_ID = "70000000-0000-4000-8000-000000000002";
const ITEM_ID = "71000000-0000-4000-8000-000000000001";
const PRODUCT_ID = "40000000-0000-4000-8000-000000000001";
const PRODUCER_ID = "30000000-0000-4000-8000-000000000001";
const ACCESS_TOKEN = "access-token";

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
  } as unknown as HomeSectionDeps;
  return { deps, rpc };
}

// 読み取りの確かめに使う。関数の名前ごとに、結果を渡す。
function readDeps(results: Record<string, Result>) {
  const rpc = vi.fn(async (name: string) => {
    const result = results[name];
    if (!result) {
      throw new Error(`置き換えていない関数が呼ばれた: ${name}`);
    }
    return result;
  });
  const createUserClient = vi.fn(() => ({ rpc }));
  const deps = {
    createUserClient,
    createPublicClient: () => ({ rpc }),
    toProductSummary: toPublicProductSummary,
  } as unknown as HomeSectionDeps;
  return { deps, rpc, createUserClient };
}

describe("normalizeHomeSectionText", () => {
  it("前後の空白を除いた、見出しと一言を返す。一言は、空でもよい", () => {
    expect(
      normalizeHomeSectionText({ heading: " 森町の癒しスポット ", note: " " }),
    ).toEqual({ ok: true, heading: "森町の癒しスポット", note: "" });
  });

  it("見出しは40文字まで、一言は80文字までを通す。文字の数は、コードポイントで数える", () => {
    const heading = "𠮷".repeat(HOME_SECTION_HEADING_MAX_LENGTH);
    const note = "𠮷".repeat(HOME_SECTION_NOTE_MAX_LENGTH);
    expect(normalizeHomeSectionText({ heading, note })).toEqual({
      ok: true,
      heading,
      note,
    });
  });

  it("空の見出しと、上限を超える見出しは、見出しの誤りにする", () => {
    expect(normalizeHomeSectionText({ heading: "  ", note: "" })).toEqual({
      ok: false,
      fields: ["heading"],
    });
    expect(
      normalizeHomeSectionText({
        heading: "あ".repeat(HOME_SECTION_HEADING_MAX_LENGTH + 1),
        note: "",
      }),
    ).toEqual({ ok: false, fields: ["heading"] });
  });

  it("上限を超える一言は、一言の誤りにする", () => {
    expect(
      normalizeHomeSectionText({
        heading: "見出し",
        note: "あ".repeat(HOME_SECTION_NOTE_MAX_LENGTH + 1),
      }),
    ).toEqual({ ok: false, fields: ["note"] });
  });

  it("途中に改行のある見出しと一言は、それぞれの誤りにする", () => {
    expect(
      normalizeHomeSectionText({ heading: "見出\nし", note: "一\r言" }),
    ).toEqual({ ok: false, fields: ["heading", "note"] });
  });
});

describe("createHomeSection", () => {
  it("整えた見出しと一言を、管理者のセッションとともに、データベースの関数に渡し、作ったセクションの id を返す", async () => {
    const { deps, rpc } = writeDeps({
      db: { data: { status: "saved", section_id: SECTION_ID }, error: null },
    });

    expect(
      await createHomeSection(deps, ACCESS_TOKEN, {
        kind: "producer",
        heading: " 森町の癒しスポット ",
        note: " ゆっくり過ごせる場所 ",
      }),
    ).toEqual({ status: "saved", sectionId: SECTION_ID });
    expect(deps.getSignedInAccount).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("admin_create_home_section", {
      ...session,
      p_kind: "producer",
      p_heading: "森町の癒しスポット",
      p_note: "ゆっくり過ごせる場所",
    });
  });

  it.each([null, member])(
    "ログインを終えた管理者でないとき(%o)は、データベースの関数を呼ばない",
    async (account) => {
      const { deps, rpc } = writeDeps({ account });

      expect(
        await createHomeSection(deps, ACCESS_TOKEN, {
          kind: "product",
          heading: "見出し",
          note: "",
        }),
      ).toEqual({ status: "not_signed_in" });
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it("見出しか一言の形が違うときは、誤りのある欄を返し、データベースの関数を呼ばない", async () => {
    const { deps, rpc } = writeDeps({});

    expect(
      await createHomeSection(deps, ACCESS_TOKEN, {
        kind: "product",
        heading: "",
        note: "",
      }),
    ).toEqual({ status: "invalid", fields: ["heading"] });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("選択肢にない種類は、データベースの関数を呼ばずに、誤りにする", async () => {
    const { deps, rpc } = writeDeps({});

    expect(
      await createHomeSection(deps, ACCESS_TOKEN, {
        kind: "article",
        heading: "見出し",
        note: "",
      }),
    ).toEqual({ status: "invalid", fields: [] });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["limit_reached", { status: "limit_reached" }],
    ["invalid", { status: "invalid", fields: [] }],
    ["rejected", { status: "not_signed_in" }],
  ])("データベースの関数が %s を返したときの結果", async (status, expected) => {
    const { deps } = writeDeps({
      db: { data: { status, section_id: null }, error: null },
    });

    expect(
      await createHomeSection(deps, ACCESS_TOKEN, {
        kind: "product",
        heading: "見出し",
        note: "",
      }),
    ).toEqual(expected);
  });

  it("saved なのに id が返らないとき、決めていない結果が返ったとき、データベースが誤りを返したときは、誤りにする", async () => {
    const input = { kind: "product", heading: "見出し", note: "" };
    await expect(
      createHomeSection(
        writeDeps({
          db: { data: { status: "saved", section_id: null }, error: null },
        }).deps,
        ACCESS_TOKEN,
        input,
      ),
    ).rejects.toThrow("id が返りませんでした");
    await expect(
      createHomeSection(
        writeDeps({
          db: { data: { status: "deleted", section_id: null }, error: null },
        }).deps,
        ACCESS_TOKEN,
        input,
      ),
    ).rejects.toThrow("結果が分かりません: deleted");
    const error = new Error("データベースの誤り");
    await expect(
      createHomeSection(
        writeDeps({ db: { data: null, error } }).deps,
        ACCESS_TOKEN,
        input,
      ),
    ).rejects.toBe(error);
  });
});

describe("updateHomeSection", () => {
  it("整えた見出しと一言を、データベースの関数に渡す", async () => {
    const { deps, rpc } = writeDeps({ db: { data: "saved", error: null } });

    expect(
      await updateHomeSection(deps, ACCESS_TOKEN, SECTION_ID, {
        heading: " 新しい見出し ",
        note: "",
      }),
    ).toEqual({ status: "saved" });
    expect(rpc).toHaveBeenCalledWith("admin_update_home_section", {
      ...session,
      p_section_id: SECTION_ID,
      p_heading: "新しい見出し",
      p_note: "",
    });
  });

  it("ログインを終えた管理者でないとき、id の形でない値、形の違う見出しでは、データベースの関数を呼ばない", async () => {
    const input = { heading: "見出し", note: "" };
    const notSignedIn = writeDeps({ account: member });
    expect(
      await updateHomeSection(
        notSignedIn.deps,
        ACCESS_TOKEN,
        SECTION_ID,
        input,
      ),
    ).toEqual({ status: "not_signed_in" });
    expect(notSignedIn.rpc).not.toHaveBeenCalled();

    const { deps, rpc } = writeDeps({});
    expect(
      await updateHomeSection(deps, ACCESS_TOKEN, "not-a-uuid", input),
    ).toEqual({ status: "not_found" });
    expect(
      await updateHomeSection(deps, ACCESS_TOKEN, SECTION_ID, {
        heading: "見出し",
        note: "あ".repeat(HOME_SECTION_NOTE_MAX_LENGTH + 1),
      }),
    ).toEqual({ status: "invalid", fields: ["note"] });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["not_found", { status: "not_found" }],
    ["invalid", { status: "invalid", fields: [] }],
    ["rejected", { status: "not_signed_in" }],
  ])("データベースの関数が %s を返したときの結果", async (status, expected) => {
    const { deps } = writeDeps({ db: { data: status, error: null } });

    expect(
      await updateHomeSection(deps, ACCESS_TOKEN, SECTION_ID, {
        heading: "見出し",
        note: "",
      }),
    ).toEqual(expected);
  });
});

// id を1つ受け取る操作と、位置も受け取る操作は、確かめる形が同じため、表にして確かめる。
const idOperations = [
  {
    name: "deleteHomeSection",
    call: (deps: HomeSectionDeps, id: string) =>
      deleteHomeSection(deps, ACCESS_TOKEN, id),
    rpcName: "admin_delete_home_section",
    args: { p_section_id: SECTION_ID },
    id: SECTION_ID,
    statuses: ["deleted", "not_found"],
  },
  {
    name: "removeHomeSectionItem",
    call: (deps: HomeSectionDeps, id: string) =>
      removeHomeSectionItem(deps, ACCESS_TOKEN, id),
    rpcName: "admin_remove_home_section_item",
    args: { p_item_id: ITEM_ID },
    id: ITEM_ID,
    statuses: ["removed", "not_found"],
  },
  {
    name: "moveHomeSection",
    call: (deps: HomeSectionDeps, id: string) =>
      moveHomeSection(deps, ACCESS_TOKEN, id, 3),
    rpcName: "admin_move_home_section",
    args: { p_section_id: SECTION_ID, p_position: 3 },
    id: SECTION_ID,
    statuses: ["moved", "unchanged", "invalid", "not_found"],
  },
  {
    name: "moveHomeSectionItem",
    call: (deps: HomeSectionDeps, id: string) =>
      moveHomeSectionItem(deps, ACCESS_TOKEN, id, 3),
    rpcName: "admin_move_home_section_item",
    args: { p_item_id: ITEM_ID, p_position: 3 },
    id: ITEM_ID,
    statuses: ["moved", "unchanged", "invalid", "not_found"],
  },
  {
    name: "addHomeSectionItem",
    call: (deps: HomeSectionDeps, id: string) =>
      addHomeSectionItem(deps, ACCESS_TOKEN, id, PRODUCT_ID),
    rpcName: "admin_add_home_section_item",
    args: { p_section_id: SECTION_ID, p_target_id: PRODUCT_ID },
    id: SECTION_ID,
    statuses: [
      "added",
      "already_added",
      "limit_reached",
      "not_listed",
      "not_found",
    ],
  },
];

describe.each(idOperations)(
  "$name",
  ({ call, rpcName, args, id, statuses }) => {
    it("管理者のセッションと id を、データベースの関数に渡し、関数が返した結果を返す", async () => {
      for (const status of statuses) {
        const { deps, rpc } = writeDeps({ db: { data: status, error: null } });

        expect(await call(deps, id)).toEqual({ status });
        expect(rpc).toHaveBeenCalledTimes(1);
        expect(rpc).toHaveBeenCalledWith(rpcName, { ...session, ...args });
      }
    });

    it("データベースの関数が rejected を返したときは、not_signed_in にする", async () => {
      const { deps } = writeDeps({ db: { data: "rejected", error: null } });

      expect(await call(deps, id)).toEqual({ status: "not_signed_in" });
    });

    it.each([null, member])(
      "ログインを終えた管理者でないとき(%o)は、データベースの関数を呼ばない",
      async (account) => {
        const { deps, rpc } = writeDeps({ account });

        expect(await call(deps, id)).toEqual({ status: "not_signed_in" });
        expect(rpc).not.toHaveBeenCalled();
      },
    );

    it("id の形でない値は、データベースの関数を呼ばずに、not_found にする", async () => {
      const { deps, rpc } = writeDeps({});

      expect(await call(deps, "not-a-uuid")).toEqual({ status: "not_found" });
      expect(rpc).not.toHaveBeenCalled();
    });

    it("この操作にない結果が返ったときと、データベースが誤りを返したときは、誤りにする", async () => {
      await expect(
        call(writeDeps({ db: { data: "saved", error: null } }).deps, id),
      ).rejects.toThrow("結果が分かりません: saved");
      const error = new Error("データベースの誤り");
      await expect(
        call(writeDeps({ db: { data: null, error } }).deps, id),
      ).rejects.toBe(error);
    });
  },
);

describe("並べ替えの位置", () => {
  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "1 以上の整数でない位置(%d)は、データベースの関数を呼ばずに、invalid にする",
    async (position) => {
      const { deps, rpc } = writeDeps({});

      expect(
        await moveHomeSection(deps, ACCESS_TOKEN, SECTION_ID, position),
      ).toEqual({ status: "invalid" });
      expect(
        await moveHomeSectionItem(deps, ACCESS_TOKEN, ITEM_ID, position),
      ).toEqual({ status: "invalid" });
      expect(rpc).not.toHaveBeenCalled();
    },
  );
});

describe("addHomeSectionItem", () => {
  it("足すものの id が、id の形でないときは、データベースの関数を呼ばずに、not_listed にする", async () => {
    const { deps, rpc } = writeDeps({});

    expect(
      await addHomeSectionItem(deps, ACCESS_TOKEN, SECTION_ID, "not-a-uuid"),
    ).toEqual({ status: "not_listed" });
    expect(rpc).not.toHaveBeenCalled();
  });
});

const adminSectionRow = {
  section_id: SECTION_ID,
  kind: "product",
  heading: "リピーター続出の商品",
  note: "何度も買われています",
  item_count: 3,
  listed_count: 2,
};

describe("listHomeSections", () => {
  it("その人のセッションで読み、セクションを、登録した数と出ている数とともに返す", async () => {
    const { deps, rpc, createUserClient } = readDeps({
      admin_list_home_sections: { data: [adminSectionRow], error: null },
    });

    expect(await listHomeSections(deps, ACCESS_TOKEN)).toEqual([
      {
        sectionId: SECTION_ID,
        kind: "product",
        heading: "リピーター続出の商品",
        note: "何度も買われています",
        itemCount: 3,
        listedCount: 2,
      },
    ]);
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(rpc).toHaveBeenCalledWith("admin_list_home_sections");
  });

  it("決めていない種類が返ったときと、データベースが誤りを返したときは、誤りにする", async () => {
    await expect(
      listHomeSections(
        readDeps({
          admin_list_home_sections: {
            data: [{ ...adminSectionRow, kind: "article" }],
            error: null,
          },
        }).deps,
        ACCESS_TOKEN,
      ),
    ).rejects.toThrow("セクションの種類が分かりません: article");
    const error = new Error("データベースの誤り");
    await expect(
      listHomeSections(
        readDeps({ admin_list_home_sections: { data: null, error } }).deps,
        ACCESS_TOKEN,
      ),
    ).rejects.toBe(error);
  });
});

describe("getHomeSection", () => {
  it("セクションと、並べたものを返す。画像のないものは、null にする", async () => {
    const { deps, rpc } = readDeps({
      admin_list_home_sections: { data: [adminSectionRow], error: null },
      admin_list_home_section_items: {
        data: [
          {
            item_id: ITEM_ID,
            target_id: PRODUCT_ID,
            name: "とうもろこし",
            photo_path: "a/b.jpg",
            listed: true,
          },
          {
            item_id: "71000000-0000-4000-8000-000000000002",
            target_id: "40000000-0000-4000-8000-000000000002",
            name: "",
            photo_path: null,
            listed: false,
          },
        ],
        error: null,
      },
    });

    // 大文字で書かれた id でも、同じセクションを見つける。
    const found = await getHomeSection(
      deps,
      ACCESS_TOKEN,
      SECTION_ID.toUpperCase(),
    );
    expect(found?.section.sectionId).toBe(SECTION_ID);
    expect(found?.items).toEqual([
      {
        itemId: ITEM_ID,
        targetId: PRODUCT_ID,
        name: "とうもろこし",
        photoPath: "a/b.jpg",
        listed: true,
      },
      {
        itemId: "71000000-0000-4000-8000-000000000002",
        targetId: "40000000-0000-4000-8000-000000000002",
        name: "",
        photoPath: null,
        listed: false,
      },
    ]);
    expect(rpc).toHaveBeenCalledWith("admin_list_home_section_items", {
      p_section_id: SECTION_ID.toUpperCase(),
    });
  });

  it("一覧にないセクションと、id の形でない値には、null を返し、並べたものを読まない", async () => {
    const { deps, rpc } = readDeps({
      admin_list_home_sections: { data: [adminSectionRow], error: null },
    });

    expect(await getHomeSection(deps, ACCESS_TOKEN, OTHER_SECTION_ID)).toBe(
      null,
    );
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(await getHomeSection(deps, ACCESS_TOKEN, "not-a-uuid")).toBe(null);
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});

const productRow = {
  section_id: SECTION_ID,
  item_position: 1,
  id: PRODUCT_ID,
  producer_id: PRODUCER_ID,
  name: "とうもろこし",
  price: 1000,
  stock: 5,
  unit_label: "本",
  photo_path: `${PRODUCER_ID}/p.jpg`,
  fulfillment_method: "shipping",
  shipping_fee_type: "free",
  flat_shipping_fee: null,
  regional_size: null,
  regional_cool: null,
  sales_stopped: true,
  producer_accepts_orders: true,
  published_at: "2026-12-01T00:00:00Z",
  section_total: 9,
};
const producerRow = {
  section_id: OTHER_SECTION_ID,
  item_position: 1,
  producer_id: PRODUCER_ID,
  display_name: "見本珈琲",
  offerings: "自家焙煎のコーヒー豆",
  introduction_head: "森町で焙煎しています。",
  cover_photo_path: `${PRODUCER_ID}/c.jpg`,
  profile_photo_path: `${PRODUCER_ID}/f.jpg`,
  section_total: 1,
};
const publicSections = [
  {
    section_id: SECTION_ID,
    kind: "product",
    heading: "リピーター続出の商品",
    note: "何度も買われています",
  },
  {
    section_id: OTHER_SECTION_ID,
    kind: "producer",
    heading: "森町の癒しスポット",
    note: "",
  },
];

describe("listPublicHomeSections", () => {
  it("すべてのセクションを、カードを8件までで読み、データベースが返した順に、種類ごとのカードの項目にして返す", async () => {
    const { deps, rpc } = readDeps({
      admin_list_home_sections_public: { data: publicSections, error: null },
      admin_list_home_section_products_public: {
        data: [
          productRow,
          { ...productRow, item_position: 2, id: "p2", sales_stopped: false },
        ],
        error: null,
      },
      admin_list_home_section_producers_public: {
        data: [producerRow],
        error: null,
      },
    });

    const sections = await listPublicHomeSections(deps);

    expect(sections).toEqual([
      {
        sectionId: SECTION_ID,
        kind: "product",
        heading: "リピーター続出の商品",
        note: "何度も買われています",
        total: 9,
        products: [
          // 販売停止中の商品は、商品の一覧と同じく、札を付けて出し、在庫を示さない。
          expect.objectContaining({
            productId: PRODUCT_ID,
            state: "stopped",
            stock: null,
          }),
          expect.objectContaining({
            productId: "p2",
            state: "available",
            stock: 5,
          }),
        ],
      },
      {
        sectionId: OTHER_SECTION_ID,
        kind: "producer",
        heading: "森町の癒しスポット",
        note: "",
        total: 1,
        producers: [
          {
            producerId: PRODUCER_ID,
            displayName: "見本珈琲",
            offerings: "自家焙煎のコーヒー豆",
            introductionHead: "森町で焙煎しています。",
            coverPhotoPath: `${PRODUCER_ID}/c.jpg`,
            profilePhotoPath: `${PRODUCER_ID}/f.jpg`,
          },
        ],
      },
    ]);
    const args = { p_section_id: null, p_per_section: 8 };
    expect(rpc).toHaveBeenCalledWith("admin_list_home_sections_public");
    expect(rpc).toHaveBeenCalledWith(
      "admin_list_home_section_products_public",
      args,
    );
    expect(rpc).toHaveBeenCalledWith(
      "admin_list_home_section_producers_public",
      args,
    );
  });

  it("読んでいる間に、出すものがなくなったセクションは、返さない", async () => {
    const { deps } = readDeps({
      admin_list_home_sections_public: { data: publicSections, error: null },
      admin_list_home_section_products_public: { data: [], error: null },
      admin_list_home_section_producers_public: {
        data: [producerRow],
        error: null,
      },
    });

    expect(
      (await listPublicHomeSections(deps)).map((section) => section.sectionId),
    ).toEqual([OTHER_SECTION_ID]);
  });

  it.each([
    "admin_list_home_sections_public",
    "admin_list_home_section_products_public",
    "admin_list_home_section_producers_public",
  ])("%s が誤りを返したときは、誤りにする", async (failing) => {
    const error = new Error("データベースの誤り");
    const ok = { data: [], error: null };
    const { deps } = readDeps({
      admin_list_home_sections_public: ok,
      admin_list_home_section_products_public: ok,
      admin_list_home_section_producers_public: ok,
      [failing]: { data: null, error },
    });

    await expect(listPublicHomeSections(deps)).rejects.toBe(error);
  });
});

describe("getPublicHomeSection", () => {
  it("そのセクションだけを、24件までで読んで返す", async () => {
    const { deps, rpc } = readDeps({
      admin_list_home_sections_public: { data: publicSections, error: null },
      admin_list_home_section_products_public: { data: [], error: null },
      admin_list_home_section_producers_public: {
        data: [producerRow],
        error: null,
      },
    });

    const section = await getPublicHomeSection(
      deps,
      OTHER_SECTION_ID.toUpperCase(),
    );

    expect(section).toMatchObject({
      sectionId: OTHER_SECTION_ID,
      kind: "producer",
      total: 1,
    });
    expect(rpc).toHaveBeenCalledWith(
      "admin_list_home_section_producers_public",
      { p_section_id: OTHER_SECTION_ID, p_per_section: 24 },
    );
  });

  it("出ていないセクションには null を返す。id の形でない値では、データベースを呼ばない", async () => {
    const { deps, rpc } = readDeps({
      admin_list_home_sections_public: { data: [], error: null },
      admin_list_home_section_products_public: { data: [], error: null },
      admin_list_home_section_producers_public: { data: [], error: null },
    });

    expect(await getPublicHomeSection(deps, SECTION_ID)).toBe(null);
    expect(rpc).toHaveBeenCalledTimes(3);
    expect(await getPublicHomeSection(deps, "not-a-uuid")).toBe(null);
    expect(rpc).toHaveBeenCalledTimes(3);
  });
});

describe("ローカルの Supabase での、トップページのセクション", () => {
  const db = createTestSupabase();
  const deps = {
    createPublicClient: () =>
      createTestAnonClient() as ReturnType<
        HomeSectionDeps["createPublicClient"]
      >,
    toProductSummary: toPublicProductSummary,
  };

  it("ログインしていない人は、セクションの、一覧に出ている商品と森びとだけを、管理者が決めた順に読む(FR-031、FR-294)", async () => {
    const shop = await createProducer(db);
    await setProducerPage(shop.producerId, { displayName: "並ぶ店" });
    const preparing = await createProducer(db);
    await setProducerPage(preparing.producerId, {
      displayName: "準備中の店",
      published: false,
    });
    const second = await createProduct(shop.producerId, {
      name: "2つ目に並べた商品",
      status: "published",
    });
    const draft = await createProduct(shop.producerId, {
      name: "下書きの商品",
      status: "draft",
    });
    const first = await createProduct(shop.producerId, {
      name: "1つ目に並べた商品",
      status: "published",
      salesStopped: true,
    });
    const products = await insertHomeSection({
      kind: "product",
      heading: "商品のセクション",
      note: "一言",
      targetIds: [first, draft, second],
    });
    const producers = await insertHomeSection({
      kind: "producer",
      heading: "森びとのセクション",
      targetIds: [preparing.producerId, shop.producerId],
    });
    const empty = await insertHomeSection({
      kind: "producer",
      heading: "出すものがないセクション",
      targetIds: [preparing.producerId],
    });

    // ほかのテストのセクションが混ざらないよう、このテストのセクションだけを見る。
    const sections = (await listPublicHomeSections(deps)).filter((section) =>
      [products, producers, empty].includes(section.sectionId),
    );
    expect(sections.map((section) => section.sectionId).sort()).toEqual(
      [products, producers].sort(),
    );

    const productSection = await getPublicHomeSection(deps, products);
    expect(productSection).toMatchObject({
      kind: "product",
      heading: "商品のセクション",
      note: "一言",
      total: 2,
    });
    expect(
      productSection?.kind === "product" &&
        productSection.products.map(({ productId, state }) => ({
          productId,
          state,
        })),
    ).toEqual([
      // 森びとが Stripe の登録を終えていないため、どちらも販売停止中で出る。
      { productId: first, state: "stopped" },
      { productId: second, state: "stopped" },
    ]);

    const producerSection = await getPublicHomeSection(deps, producers);
    expect(producerSection).toMatchObject({ kind: "producer", total: 1 });
    expect(
      producerSection?.kind === "producer" &&
        producerSection.producers.map((producer) => producer.producerId),
    ).toEqual([shop.producerId]);
    // 森びとの画像は、プロフィール画像ではなく、カバー画像である。
    // 表は、シークレットキーでは読めないため、データベースに直接接続して読む。
    const sql = openTestDatabase();
    const [page] = await sql<
      { cover_photo_path: string; profile_photo_path: string }[]
    >`
      select cover_photo_path, profile_photo_path
      from public.producer_pages
      where producer_id = ${shop.producerId}
    `;
    await sql.end();
    expect(page.cover_photo_path).not.toBe(page.profile_photo_path);
    expect(
      producerSection?.kind === "producer" && producerSection.producers[0],
    ).toMatchObject({
      coverPhotoPath: page.cover_photo_path,
      profilePhotoPath: page.profile_photo_path,
    });

    expect(await getPublicHomeSection(deps, empty)).toBe(null);
  });

  it("ログインしていない人は、セクションの表を、直接は読めない(AUTH-039)", async () => {
    await insertHomeSection({ kind: "product", heading: "読めないセクション" });

    const anon = createTestAnonClient();
    const sections = await anon.from("home_sections").select("id");
    const items = await anon.from("home_section_items").select("id");

    expect(sections.data ?? []).toEqual([]);
    expect(items.data ?? []).toEqual([]);
    expect(sections.error).not.toBe(null);
    expect(items.error).not.toBe(null);
  });
});
