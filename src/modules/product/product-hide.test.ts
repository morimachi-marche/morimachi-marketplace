import { describe, expect, it, vi } from "vitest";

import type { SignedInAccount } from "@/modules/account";

import {
  ADMIN_PRODUCTS_PAGE_SIZE,
  getProductHide,
  getProductHideNoticeRecipient,
  hideProduct,
  listAdminProducts,
  listOwnProductHideReasons,
  listProductHideRecords,
  normalizeProductHideReason,
  PRODUCT_HIDE_REASON_MAX_LENGTH,
  type ProductHideDeps,
  unhideProduct,
} from "./product-hide";

// 管理者が、商品を公開停止にし、公開停止を解除する操作(SCR-049。FR-177〜FR-184、FR-203、FR-221、FR-224)の分岐を確かめる。
// データベースを置き換え、データベースの関数が返した結果を、画面に返す結果へ分ける処理を、1つずつ確かめる。
// データベースの関数が、実際にその結果を返すこと(管理者だけが変えられること、状態、記録、通知が書かれること、読める範囲)は、
// pgTAP のテスト(supabase/tests/database/product_hides.test.sql)で確かめている。

const PRODUCT_ID = "50000000-0000-4000-8000-000000000001";
const OTHER_PRODUCT_ID = "50000000-0000-4000-8000-000000000002";
const PRODUCER_ID = "30000000-0000-4000-8000-000000000001";
const NOTIFICATION_ID = "60000000-0000-4000-8000-000000000001";
const HIDE_RECORD_ID = "70000000-0000-4000-8000-000000000001";
const ACCESS_TOKEN = "access-token";

const admin: SignedInAccount = {
  sessionId: "10000000-0000-4000-8000-0000000000b1",
  authUserId: "00000000-0000-4000-8000-0000000000b1",
  email: "staff@example.com",
  emailKey: "\\x00",
  accountKind: "admin",
};

type Result = { data: unknown; error: unknown };

function deps(
  options: {
    account?: SignedInAccount | null;
    db?: Result;
    user?: Result | Result[];
    replaceHiddenPhotos?: () => Promise<unknown>;
  } = {},
) {
  const rpc = vi.fn(async (name: string) => {
    if (!options.db) {
      throw new Error(`置き換えていない関数が呼ばれた: ${name}`);
    }
    return options.db;
  });
  // 並びを渡したときは、呼ばれるたびに、次の結果を返す。
  const userResults = Array.isArray(options.user)
    ? [...options.user]
    : undefined;
  const nextUser = async () =>
    userResults ? userResults.shift() : (options.user as Result | undefined);
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    in: vi.fn(() => query),
    order: vi.fn(nextUser),
    maybeSingle: vi.fn(nextUser),
  };
  const userRpc = vi.fn(nextUser);
  const from = vi.fn(() => query);
  const createUserClient = vi.fn(() => ({ rpc: userRpc, from }));
  const replaceHiddenPhotos = vi.fn(
    options.replaceHiddenPhotos ?? (async () => ({ replaced: 0, failed: 0 })),
  );
  const d = {
    db: { rpc, from },
    createUserClient,
    replaceHiddenPhotos,
    getSignedInAccount: vi.fn(async () =>
      options.account === undefined ? admin : options.account,
    ),
  } as unknown as ProductHideDeps;
  return {
    deps: d,
    rpc,
    userRpc,
    from,
    query,
    createUserClient,
    replaceHiddenPhotos,
  };
}

function result(status: string, notificationIds: string[] | null = []) {
  return { data: { status, notification_ids: notificationIds }, error: null };
}

describe("normalizeProductHideReason", () => {
  it("前後の空白を除き、送るときに CRLF になった改行を LF にそろえる", () => {
    expect(normalizeProductHideReason("  1行目\r\n2行目\n ")).toBe(
      "1行目\n2行目",
    );
  });

  it("空と、空白だけの理由は、受け付けない(FR-177)", () => {
    expect(normalizeProductHideReason("")).toBeNull();
    expect(normalizeProductHideReason(" \r\n ")).toBeNull();
  });

  it("上限の長さちょうどは受け付け(改行は1文字、サロゲートペアは1文字)、超えると断る", () => {
    const max = PRODUCT_HIDE_REASON_MAX_LENGTH;
    expect(max).toBe(500);
    expect(normalizeProductHideReason("あ".repeat(max))).toHaveLength(max);
    expect(
      normalizeProductHideReason(`${"𠮷".repeat(max - 2)}\r\nあ`),
    ).not.toBeNull();
    expect(normalizeProductHideReason("あ".repeat(max + 1))).toBeNull();
  });
});

// 解除の画面が示していた公開停止の記録の id を添えて、解除する(2つの操作を、同じ形で確かめるため)。
function unhideShown(
  d: ProductHideDeps,
  accessToken: string,
  id: string,
  reason: string,
) {
  return unhideProduct(d, accessToken, id, HIDE_RECORD_ID, reason);
}

describe.each([
  ["hideProduct", hideProduct, "product_admin_hide", "hidden"],
  ["unhideProduct", unhideShown, "product_admin_unhide", "unhidden"],
] as const)("%s", (_name, operation, functionName, done) => {
  it("ログインを終えた画面でないときは、データベースを呼ばずに断る", async () => {
    const { deps: d, rpc } = deps({ account: null });
    expect(await operation(d, ACCESS_TOKEN, PRODUCT_ID, "理由")).toEqual({
      status: "not_signed_in",
    });
    expect(d.getSignedInAccount).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("会員(生産者の本人を含む)の画面からは、データベースを呼ばずに断る(FR-203)", async () => {
    const { deps: d, rpc } = deps({
      account: { ...admin, accountKind: "member" },
    });
    expect(await operation(d, ACCESS_TOKEN, PRODUCT_ID, "理由")).toEqual({
      status: "not_signed_in",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("形の違う商品の id は、データベースを呼ばずに not_found を返す", async () => {
    const { deps: d, rpc } = deps();
    expect(await operation(d, ACCESS_TOKEN, "not-a-uuid", "理由")).toEqual({
      status: "not_found",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("理由が空か、長すぎるときは、データベースを呼ばずに invalid_reason を返す(FR-177、FR-221)", async () => {
    const { deps: d, rpc } = deps();
    expect(await operation(d, ACCESS_TOKEN, PRODUCT_ID, "  ")).toEqual({
      status: "invalid_reason",
    });
    expect(
      await operation(
        d,
        ACCESS_TOKEN,
        PRODUCT_ID,
        "あ".repeat(PRODUCT_HIDE_REASON_MAX_LENGTH + 1),
      ),
    ).toEqual({ status: "invalid_reason" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("この画面のセッション、商品の id、形を直した理由で、シークレットキーの関数を呼び、変えたときは、通知の id を返す", async () => {
    const { deps: d, rpc } = deps({ db: result(done, [NOTIFICATION_ID]) });
    expect(
      await operation(d, ACCESS_TOKEN, PRODUCT_ID, " 表示に誤りがある\r\n "),
    ).toEqual({ status: done, notificationIds: [NOTIFICATION_ID] });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith(functionName, {
      p_session_id: admin.sessionId,
      p_auth_user_id: admin.authUserId,
      p_product_id: PRODUCT_ID,
      p_reason: "表示に誤りがある",
      // 解除するときだけ、画面が示していた公開停止の記録の id を渡す(Issue #490)。
      ...(done === "unhidden" ? { p_hide_record_id: HIDE_RECORD_ID } : {}),
    });
  });

  it("通知の id がない結果(null)は、空の並びにする", async () => {
    const { deps: d } = deps({ db: result(done, null) });
    expect(await operation(d, ACCESS_TOKEN, PRODUCT_ID, "理由")).toEqual({
      status: done,
      notificationIds: [],
    });
  });

  it("データベースの関数が、ログインを終えた管理者でないと断ったときは、not_signed_in を返す(SYS-018)", async () => {
    const { deps: d } = deps({ db: result("rejected") });
    expect(await operation(d, ACCESS_TOKEN, PRODUCT_ID, "理由")).toEqual({
      status: "not_signed_in",
    });
  });

  it.each(["invalid_reason", "not_found"] as const)(
    "データベースの関数の %s は、そのまま返す",
    async (status) => {
      const { deps: d } = deps({ db: result(status) });
      expect(await operation(d, ACCESS_TOKEN, PRODUCT_ID, "理由")).toEqual({
        status,
      });
    },
  );

  it("知らない結果と、呼び出しの誤りは、投げる", async () => {
    const unknown = deps({ db: result("something_else") });
    await expect(
      operation(unknown.deps, ACCESS_TOKEN, PRODUCT_ID, "理由"),
    ).rejects.toThrow("something_else");
    const failed = deps({
      db: { data: null, error: new Error("接続できない") },
    });
    await expect(
      operation(failed.deps, ACCESS_TOKEN, PRODUCT_ID, "理由"),
    ).rejects.toThrow("接続できない");
  });
});

describe("公開停止にした商品の写真の置き換え(FR-178)", () => {
  it("公開停止にしたら、その商品の写真を、前の URL で読めなくする処理を呼ぶ", async () => {
    const { deps: d, replaceHiddenPhotos } = deps({
      db: result("hidden", [NOTIFICATION_ID]),
    });
    await hideProduct(d, ACCESS_TOKEN, PRODUCT_ID, "理由");
    expect(replaceHiddenPhotos).toHaveBeenCalledTimes(1);
    expect(replaceHiddenPhotos).toHaveBeenCalledWith(PRODUCT_ID);
  });

  it("写真の置き換えが失敗しても、公開停止にした結果と通知の id は、そのまま返す(残りは、5分ごとの処理が置き換える。OPS-051)", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const { deps: d } = deps({
      db: result("hidden", [NOTIFICATION_ID]),
      replaceHiddenPhotos: async () => {
        throw new Error("コピーできない");
      },
    });
    expect(await hideProduct(d, ACCESS_TOKEN, PRODUCT_ID, "理由")).toEqual({
      status: "hidden",
      notificationIds: [NOTIFICATION_ID],
    });
    expect(logged).toHaveBeenCalledTimes(1);
    logged.mockRestore();
  });

  it.each(["already_hidden", "not_published", "removed", "not_found"] as const)(
    "公開停止にしなかったとき(%s)は、写真を置き換えない",
    async (status) => {
      const { deps: d, replaceHiddenPhotos } = deps({ db: result(status) });
      expect(await hideProduct(d, ACCESS_TOKEN, PRODUCT_ID, "理由")).toEqual({
        status,
      });
      expect(replaceHiddenPhotos).not.toHaveBeenCalled();
    },
  );

  it("公開停止を解除したときは、写真を置き換えない", async () => {
    const { deps: d, replaceHiddenPhotos } = deps({
      db: result("unhidden", [NOTIFICATION_ID]),
    });
    await unhideProduct(d, ACCESS_TOKEN, PRODUCT_ID, HIDE_RECORD_ID, "理由");
    expect(replaceHiddenPhotos).not.toHaveBeenCalled();
  });
});

describe("操作ごとの結果", () => {
  it("hideProduct は、解除するときだけの結果(not_hidden)が返ったときは、投げる", async () => {
    const { deps: d } = deps({ db: result("not_hidden") });
    await expect(
      hideProduct(d, ACCESS_TOKEN, PRODUCT_ID, "理由"),
    ).rejects.toThrow("not_hidden");
  });

  it("unhideProduct は、not_hidden を、そのまま返す", async () => {
    const { deps: d } = deps({ db: result("not_hidden") });
    expect(
      await unhideProduct(d, ACCESS_TOKEN, PRODUCT_ID, HIDE_RECORD_ID, "理由"),
    ).toEqual({
      status: "not_hidden",
    });
  });

  it.each(["already_hidden", "not_published", "removed"] as const)(
    "unhideProduct は、公開停止にするときだけの結果(%s)が返ったときは、投げる",
    async (status) => {
      const { deps: d } = deps({ db: result(status) });
      await expect(
        unhideProduct(d, ACCESS_TOKEN, PRODUCT_ID, HIDE_RECORD_ID, "理由"),
      ).rejects.toThrow(status);
    },
  );
});

describe("解除するのは、画面が示していた公開停止だけである(Issue #490。FR-203)", () => {
  it("画面が示していた公開停止が、今の公開停止でないとき(hide_changed)は、そのまま返す", async () => {
    const { deps: d } = deps({ db: result("hide_changed") });
    expect(
      await unhideProduct(d, ACCESS_TOKEN, PRODUCT_ID, HIDE_RECORD_ID, "理由"),
    ).toEqual({ status: "hide_changed" });
  });

  it.each(["", "not-a-uuid"])(
    "記録の id がないときと、形が違うとき(%j)は、どの記録でもない id を渡し、データベースの関数に確かめさせる",
    async (hideRecordId) => {
      const { deps: d, rpc } = deps({ db: result("hide_changed") });
      expect(
        await unhideProduct(d, ACCESS_TOKEN, PRODUCT_ID, hideRecordId, "理由"),
      ).toEqual({ status: "hide_changed" });
      expect(rpc).toHaveBeenCalledWith(
        "product_admin_unhide",
        expect.objectContaining({
          p_hide_record_id: "00000000-0000-0000-0000-000000000000",
        }),
      );
    },
  );
});

describe("getProductHide", () => {
  it("その人のアクセストークンで、今の公開停止を読む関数を呼び、記録の id、理由、日時を返す", async () => {
    const {
      deps: d,
      userRpc,
      createUserClient,
    } = deps({
      user: {
        data: [
          {
            id: HIDE_RECORD_ID,
            reason: "表示に誤りがある",
            changed_at: "2026-12-29T00:15:00Z",
          },
        ],
        error: null,
      },
    });
    expect(await getProductHide(d, ACCESS_TOKEN, PRODUCT_ID)).toEqual({
      recordId: HIDE_RECORD_ID,
      reason: "表示に誤りがある",
      hiddenAt: "2026-12-29T00:15:00Z",
    });
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(userRpc).toHaveBeenCalledWith("product_admin_get_hide", {
      p_product_id: PRODUCT_ID,
    });
  });

  it("公開停止でないとき(行がない)は、null を返す", async () => {
    const { deps: d } = deps({ user: { data: [], error: null } });
    expect(await getProductHide(d, ACCESS_TOKEN, PRODUCT_ID)).toBeNull();
  });

  it("形の違う id は、データベースを呼ばずに null を返す", async () => {
    const { deps: d, createUserClient } = deps();
    expect(await getProductHide(d, ACCESS_TOKEN, "not-a-uuid")).toBeNull();
    expect(createUserClient).not.toHaveBeenCalled();
  });

  it("呼び出しの誤りは、投げる", async () => {
    const { deps: d } = deps({
      user: { data: null, error: new Error("接続できない") },
    });
    await expect(getProductHide(d, ACCESS_TOKEN, PRODUCT_ID)).rejects.toThrow(
      "接続できない",
    );
  });
});

describe("listProductHideRecords", () => {
  it("その人のアクセストークンで、記録を読む関数を呼び、消えた管理者のメールアドレスは null にする(FR-184)", async () => {
    const {
      deps: d,
      userRpc,
      createUserClient,
    } = deps({
      user: {
        data: [
          {
            changed_at: "2026-12-27T03:00:00Z",
            action: "unhidden",
            reason: "直したことを確認した",
            changed_by_email: "owner@example.com",
          },
          {
            changed_at: "2026-12-27T01:00:00Z",
            action: "hidden",
            reason: "表示に誤りがある",
            changed_by_email: null,
          },
        ],
        error: null,
      },
    });
    expect(await listProductHideRecords(d, ACCESS_TOKEN, PRODUCT_ID)).toEqual([
      {
        changedAt: "2026-12-27T03:00:00Z",
        action: "unhidden",
        reason: "直したことを確認した",
        changedByEmail: "owner@example.com",
      },
      {
        changedAt: "2026-12-27T01:00:00Z",
        action: "hidden",
        reason: "表示に誤りがある",
        changedByEmail: null,
      },
    ]);
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(userRpc).toHaveBeenCalledWith("product_admin_list_hide_records", {
      p_product_id: PRODUCT_ID,
    });
  });

  it("形の違う商品の id は、データベースを呼ばずに空を返す", async () => {
    const { deps: d, createUserClient } = deps();
    expect(await listProductHideRecords(d, ACCESS_TOKEN, "x")).toEqual([]);
    expect(createUserClient).not.toHaveBeenCalled();
  });

  it("知らない操作の記録と、読み取りの誤りは、投げる", async () => {
    const unknown = deps({
      user: {
        data: [
          {
            changed_at: "2026-12-27T01:00:00Z",
            action: "removed",
            reason: "理由",
            changed_by_email: null,
          },
        ],
        error: null,
      },
    });
    await expect(
      listProductHideRecords(unknown.deps, ACCESS_TOKEN, PRODUCT_ID),
    ).rejects.toThrow("removed");
    const failed = deps({ user: { data: null, error: new Error("読めない") } });
    await expect(
      listProductHideRecords(failed.deps, ACCESS_TOKEN, PRODUCT_ID),
    ).rejects.toThrow("読めない");
  });
});

describe("listOwnProductHideReasons", () => {
  const owner = { accessToken: ACCESS_TOKEN, producerId: PRODUCER_ID };

  it("その人のアクセストークンで、自分の商品の「公開停止にした」記録を新しい順に読み、商品ごとに、いちばん新しい理由を返す(FR-180)", async () => {
    const {
      deps: d,
      from,
      query,
      createUserClient,
    } = deps({
      user: {
        data: [
          { product_id: PRODUCT_ID, reason: "2回目の理由" },
          { product_id: OTHER_PRODUCT_ID, reason: "別の商品の理由" },
          { product_id: PRODUCT_ID, reason: "1回目の理由" },
        ],
        error: null,
      },
    });
    const reasons = await listOwnProductHideReasons(d, owner, [
      PRODUCT_ID,
      "not-a-uuid",
      OTHER_PRODUCT_ID,
    ]);
    expect([...reasons]).toEqual([
      [PRODUCT_ID, "2回目の理由"],
      [OTHER_PRODUCT_ID, "別の商品の理由"],
    ]);
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(from).toHaveBeenCalledWith("product_hide_records");
    // 行ごとの決まりに任せず、生産者の id でも絞る。解除した記録の理由は、読まない。
    expect(query.eq).toHaveBeenCalledWith("producer_id", PRODUCER_ID);
    expect(query.eq).toHaveBeenCalledWith("action", "hidden");
    // 形の違う id は、渡さない。
    expect(query.in).toHaveBeenCalledWith("product_id", [
      PRODUCT_ID,
      OTHER_PRODUCT_ID,
    ]);
    expect(query.order).toHaveBeenCalledWith("changed_at", {
      ascending: false,
    });
  });

  it("商品を渡さないときと、形の違う id だけのときは、データベースを呼ばずに空を返す", async () => {
    const { deps: d, createUserClient } = deps();
    expect((await listOwnProductHideReasons(d, owner, [])).size).toBe(0);
    expect((await listOwnProductHideReasons(d, owner, ["x"])).size).toBe(0);
    expect(createUserClient).not.toHaveBeenCalled();
  });

  it("読み取りの誤りは、投げる", async () => {
    const { deps: d } = deps({
      user: { data: null, error: new Error("読めない") },
    });
    await expect(
      listOwnProductHideReasons(d, owner, [PRODUCT_ID]),
    ).rejects.toThrow("読めない");
  });
});

describe("listAdminProducts(SCR-049)", () => {
  const row = {
    id: PRODUCT_ID,
    producer_id: PRODUCER_ID,
    producer_name: "見本農園",
    producer_removed: false,
    name: "りんご 5kg",
    photo_path: `${PRODUCER_ID}/40000000-0000-4000-8000-000000000001.jpg`,
    status: "published",
    sales_stopped: true,
    stock: 3,
    hidden_at: "2026-12-27T01:00:00Z",
    hidden_reason: "表示に誤りがある",
    edited_at: "2026-12-27T02:00:00Z",
    total_count: 41,
  };

  it("その人のアクセストークンで、さがす関数を呼び、画面に並べる項目にする", async () => {
    const {
      deps: d,
      userRpc,
      createUserClient,
    } = deps({
      user: {
        data: [
          row,
          {
            ...row,
            id: OTHER_PRODUCT_ID,
            producer_name: null,
            producer_removed: true,
            photo_path: null,
            status: "archived",
            hidden_at: null,
            hidden_reason: null,
            edited_at: null,
          },
        ],
        error: null,
      },
    });
    expect(
      await listAdminProducts(d, ACCESS_TOKEN, {
        onlyHidden: true,
        producerId: PRODUCER_ID,
        keyword: "りんご",
        page: 3,
      }),
    ).toEqual({
      products: [
        {
          productId: PRODUCT_ID,
          producerId: PRODUCER_ID,
          producerName: "見本農園",
          producerRemoved: false,
          name: "りんご 5kg",
          photoPath: row.photo_path,
          status: "published",
          salesStopped: true,
          stock: 3,
          hiddenAt: "2026-12-27T01:00:00Z",
          hiddenReason: "表示に誤りがある",
          editedAt: "2026-12-27T02:00:00Z",
        },
        {
          productId: OTHER_PRODUCT_ID,
          producerId: PRODUCER_ID,
          producerName: null,
          producerRemoved: true,
          name: "りんご 5kg",
          photoPath: null,
          status: "archived",
          salesStopped: true,
          stock: 3,
          hiddenAt: null,
          hiddenReason: null,
          editedAt: null,
        },
      ],
      total: 41,
    });
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(userRpc).toHaveBeenCalledTimes(1);
    expect(userRpc).toHaveBeenCalledWith("product_admin_list", {
      p_only_hidden: true,
      p_producer_id: PRODUCER_ID,
      p_keyword: "りんご",
      p_limit: ADMIN_PRODUCTS_PAGE_SIZE,
      p_offset: 2 * ADMIN_PRODUCTS_PAGE_SIZE,
    });
  });

  it("生産者と言葉を渡さないときは、空の値を渡す(絞り込まない)", async () => {
    const { deps: d, userRpc } = deps({ user: { data: [], error: null } });
    expect(
      await listAdminProducts(d, ACCESS_TOKEN, { onlyHidden: false, page: 1 }),
    ).toEqual({ products: [], total: 0 });
    expect(userRpc).toHaveBeenCalledTimes(1);
    expect(userRpc).toHaveBeenCalledWith("product_admin_list", {
      p_only_hidden: false,
      p_producer_id: null,
      p_keyword: null,
      p_limit: ADMIN_PRODUCTS_PAGE_SIZE,
      p_offset: 0,
    });
  });

  it("最後のページを超えたときは、最初の1件を読み直して、全体の件数を返す", async () => {
    const { deps: d, userRpc } = deps({
      user: [
        { data: [], error: null },
        { data: [row], error: null },
      ],
    });
    expect(
      await listAdminProducts(d, ACCESS_TOKEN, { onlyHidden: false, page: 4 }),
    ).toEqual({ products: [], total: 41 });
    expect(userRpc).toHaveBeenCalledTimes(2);
    expect(userRpc).toHaveBeenLastCalledWith(
      "product_admin_list",
      expect.objectContaining({ p_limit: 1, p_offset: 0 }),
    );
  });

  it("最後のページを超え、1件もないときは、全体の件数を0にする", async () => {
    const { deps: d } = deps({
      user: [
        { data: [], error: null },
        { data: [], error: null },
      ],
    });
    expect(
      await listAdminProducts(d, ACCESS_TOKEN, { onlyHidden: true, page: 2 }),
    ).toEqual({ products: [], total: 0 });
  });

  it("形の違う生産者の id は、データベースを呼ばずに空を返す", async () => {
    const { deps: d, createUserClient } = deps();
    expect(
      await listAdminProducts(d, ACCESS_TOKEN, {
        onlyHidden: false,
        producerId: "x",
        page: 1,
      }),
    ).toEqual({ products: [], total: 0 });
    expect(createUserClient).not.toHaveBeenCalled();
  });

  it.each([0, -1, 1.5, Number.NaN])(
    "ページの番号が正しくないとき(%s)は、投げる",
    async (page) => {
      const { deps: d } = deps();
      await expect(
        listAdminProducts(d, ACCESS_TOKEN, { onlyHidden: false, page }),
      ).rejects.toThrow("ページの番号");
    },
  );

  it("読み取りの誤りは、最初の読み取りでも、読み直しでも、投げる", async () => {
    const failed = deps({ user: { data: null, error: new Error("読めない") } });
    await expect(
      listAdminProducts(failed.deps, ACCESS_TOKEN, {
        onlyHidden: false,
        page: 1,
      }),
    ).rejects.toThrow("読めない");
    const failedAgain = deps({
      user: [
        { data: [], error: null },
        { data: null, error: new Error("読み直せない") },
      ],
    });
    await expect(
      listAdminProducts(failedAgain.deps, ACCESS_TOKEN, {
        onlyHidden: false,
        page: 2,
      }),
    ).rejects.toThrow("読み直せない");
  });
});

describe("getProductHideNoticeRecipient(IF-082)", () => {
  function noticeDeps(record: Result, recipient: { to: string } | null) {
    const query = {
      select: vi.fn(() => query),
      eq: vi.fn(() => query),
      maybeSingle: vi.fn(async () => record),
    };
    const from = vi.fn(() => query);
    const getProducerRecipient = vi.fn(async () => recipient);
    return {
      deps: { db: { from }, getProducerRecipient } as unknown as Parameters<
        typeof getProductHideNoticeRecipient
      >[0],
      from,
      query,
      getProducerRecipient,
    };
  }
  const hiddenRecord = {
    action: "hidden",
    reason: "表示に誤りがある",
    product_id: PRODUCT_ID,
    product_name: "りんご 5kg",
    producer_id: PRODUCER_ID,
    restored_status: null,
    restored_sales_stopped: null,
  };

  it("通知の id で記録を読み、生産者の宛先と、記録したときの商品の名前と理由を返す", async () => {
    const fake = noticeDeps(
      { data: hiddenRecord, error: null },
      { to: "p1@example.com" },
    );
    expect(
      await getProductHideNoticeRecipient(fake.deps, NOTIFICATION_ID),
    ).toEqual({
      to: "p1@example.com",
      action: "hidden",
      productId: PRODUCT_ID,
      productName: "りんご 5kg",
      reason: "表示に誤りがある",
      archived: false,
      salesStopped: false,
    });
    expect(fake.from).toHaveBeenCalledWith("product_hide_records");
    expect(fake.query.eq).toHaveBeenCalledWith(
      "notification_id",
      NOTIFICATION_ID,
    );
    expect(fake.getProducerRecipient).toHaveBeenCalledWith(PRODUCER_ID);
  });

  it.each([
    ["published", false, false, false],
    ["published", true, false, true],
    ["archived", true, true, true],
  ] as const)(
    "解除した記録の、解除したときの状態(%s、販売を止めていたか %s)を返す",
    async (restoredStatus, restoredStopped, archived, salesStopped) => {
      const fake = noticeDeps(
        {
          data: {
            ...hiddenRecord,
            action: "unhidden",
            restored_status: restoredStatus,
            restored_sales_stopped: restoredStopped,
          },
          error: null,
        },
        { to: "p1@example.com" },
      );
      expect(
        await getProductHideNoticeRecipient(fake.deps, NOTIFICATION_ID),
      ).toMatchObject({ action: "unhidden", archived, salesStopped });
    },
  );

  it("記録がないときは、宛先を読まずに null を返す", async () => {
    const fake = noticeDeps({ data: null, error: null }, { to: "x" });
    expect(
      await getProductHideNoticeRecipient(fake.deps, NOTIFICATION_ID),
    ).toBeNull();
    expect(fake.getProducerRecipient).not.toHaveBeenCalled();
  });

  it("宛先を読めないとき(退会した会員)は、null を返す", async () => {
    const fake = noticeDeps({ data: hiddenRecord, error: null }, null);
    expect(
      await getProductHideNoticeRecipient(fake.deps, NOTIFICATION_ID),
    ).toBeNull();
  });

  it("読み取りの誤りと、知らない操作の記録は、投げる", async () => {
    const failed = noticeDeps(
      { data: null, error: new Error("読めない") },
      null,
    );
    await expect(
      getProductHideNoticeRecipient(failed.deps, NOTIFICATION_ID),
    ).rejects.toThrow("読めない");
    const unknown = noticeDeps(
      { data: { ...hiddenRecord, action: "removed" }, error: null },
      { to: "p1@example.com" },
    );
    await expect(
      getProductHideNoticeRecipient(unknown.deps, NOTIFICATION_ID),
    ).rejects.toThrow("removed");
  });
});
