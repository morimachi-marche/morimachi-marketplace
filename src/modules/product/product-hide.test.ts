import { describe, expect, it, vi } from "vitest";

import type { SignedInAccount } from "@/modules/account";

import {
  ADMIN_PRODUCTS_PAGE_SIZE,
  countFixReportedProducts,
  getProductHideNoticeRecipient,
  getProductHideUnresolvedRecipient,
  hideProduct,
  listAdminProducts,
  listFixReportedProducts,
  listOwnHiddenProducts,
  listOwnProductOpenHides,
  listProductHideRecords,
  listProductOpenHides,
  normalizeProductHideReason,
  PRODUCT_HIDE_REASON_MAX_LENGTH,
  type ProductHideDeps,
  reportProductHideFix,
  sendProductHideUnresolved,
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
const OTHER_HIDE_RECORD_ID = "70000000-0000-4000-8000-000000000002";
const UNHIDE_RECORD_ID = "70000000-0000-4000-8000-000000000003";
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
    not: vi.fn(() => query),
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

// 解除のページが示していた公開停止の記録の id を添えて、解除する(2つの操作を、同じ形で確かめるため)。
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
      // 解除するときだけ、解除する公開停止の記録の id を渡す(Issue #490、Issue #492)。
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

  it("公開停止の商品に、公開停止を追加したとき(hide_added)は、通知の id を返し、写真は置き換えない(公開されていたことがある写真は、最初の公開停止で置き換えてある)", async () => {
    const { deps: d, replaceHiddenPhotos } = deps({
      db: result("hide_added", [NOTIFICATION_ID]),
    });
    expect(await hideProduct(d, ACCESS_TOKEN, PRODUCT_ID, "別の理由")).toEqual({
      status: "hide_added",
      notificationIds: [NOTIFICATION_ID],
    });
    expect(replaceHiddenPhotos).not.toHaveBeenCalled();
  });

  it.each([
    "duplicate_reason",
    "not_published",
    "removed",
    "not_found",
  ] as const)(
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
  it.each(["not_hidden", "already_unhidden", "unhidden_one"] as const)(
    "hideProduct は、解除するときだけの結果(%s)が返ったときは、投げる",
    async (status) => {
      const { deps: d } = deps({ db: result(status) });
      await expect(
        hideProduct(d, ACCESS_TOKEN, PRODUCT_ID, "理由"),
      ).rejects.toThrow(status);
    },
  );

  it("unhideProduct は、not_hidden を、そのまま返す", async () => {
    const { deps: d } = deps({ db: result("not_hidden") });
    expect(
      await unhideProduct(d, ACCESS_TOKEN, PRODUCT_ID, HIDE_RECORD_ID, "理由"),
    ).toEqual({
      status: "not_hidden",
    });
  });

  it.each([
    "hide_added",
    "duplicate_reason",
    "not_published",
    "removed",
  ] as const)(
    "unhideProduct は、公開停止にするときだけの結果(%s)が返ったときは、投げる",
    async (status) => {
      const { deps: d } = deps({ db: result(status) });
      await expect(
        unhideProduct(d, ACCESS_TOKEN, PRODUCT_ID, HIDE_RECORD_ID, "理由"),
      ).rejects.toThrow(status);
    },
  );
});

describe("解除するのは、解除のページが示していた1件だけである(Issue #490、Issue #492。FR-203)", () => {
  it("1件を解除し、ほかの公開停止が残っているとき(unhidden_one)は、通知の id を返す", async () => {
    const { deps: d } = deps({ db: result("unhidden_one", [NOTIFICATION_ID]) });
    expect(
      await unhideProduct(d, ACCESS_TOKEN, PRODUCT_ID, HIDE_RECORD_ID, "理由"),
    ).toEqual({ status: "unhidden_one", notificationIds: [NOTIFICATION_ID] });
  });

  it("その公開停止が、すでに解除されているとき(already_unhidden)は、そのまま返す", async () => {
    const { deps: d } = deps({ db: result("already_unhidden") });
    expect(
      await unhideProduct(d, ACCESS_TOKEN, PRODUCT_ID, HIDE_RECORD_ID, "理由"),
    ).toEqual({ status: "already_unhidden" });
  });

  it.each(["", "not-a-uuid"])(
    "記録の id がないときと、形が違うとき(%j)は、どの記録でもない id を渡し、データベースの関数に確かめさせる",
    async (hideRecordId) => {
      const { deps: d, rpc } = deps({ db: result("already_unhidden") });
      expect(
        await unhideProduct(d, ACCESS_TOKEN, PRODUCT_ID, hideRecordId, "理由"),
      ).toEqual({ status: "already_unhidden" });
      expect(rpc).toHaveBeenCalledWith(
        "product_admin_unhide",
        expect.objectContaining({
          p_hide_record_id: "00000000-0000-0000-0000-000000000000",
        }),
      );
    },
  );
});

describe("listProductOpenHides", () => {
  it("その人のアクセストークンで、解除されていない公開停止を読む関数を呼び、商品ごとに、記録の id、理由、日時を、返ってきた順(公開停止にした順)で返す", async () => {
    const {
      deps: d,
      userRpc,
      createUserClient,
    } = deps({
      user: {
        data: [
          {
            product_id: PRODUCT_ID,
            id: HIDE_RECORD_ID,
            reason: "表示に誤りがある",
            changed_at: "2026-12-27T00:15:00Z",
            // 修正の報告があり、前に、修正が済んでいないことを伝えている。
            fix_reported_at: "2026-12-29T03:00:00Z",
            unresolved_body: "2枚目の写真が、まだ前のままです",
            unresolved_sent_at: "2026-12-28T05:00:00Z",
          },
          {
            product_id: PRODUCT_ID,
            id: OTHER_HIDE_RECORD_ID,
            reason: "写真に別の商品が写っている",
            changed_at: "2026-12-29T00:15:00Z",
            fix_reported_at: null,
            unresolved_body: null,
            unresolved_sent_at: null,
          },
          {
            product_id: OTHER_PRODUCT_ID,
            id: UNHIDE_RECORD_ID,
            reason: "別の商品の理由",
            changed_at: "2026-12-28T00:15:00Z",
            fix_reported_at: "2026-12-29T04:00:00Z",
            unresolved_body: null,
            unresolved_sent_at: null,
          },
        ],
        error: null,
      },
    });
    const hides = await listProductOpenHides(d, ACCESS_TOKEN, [
      PRODUCT_ID,
      "not-a-uuid",
      OTHER_PRODUCT_ID,
    ]);
    expect([...hides]).toEqual([
      [
        PRODUCT_ID,
        [
          {
            recordId: HIDE_RECORD_ID,
            reason: "表示に誤りがある",
            hiddenAt: "2026-12-27T00:15:00Z",
            fixReportedAt: "2026-12-29T03:00:00Z",
            unresolvedNote: {
              body: "2枚目の写真が、まだ前のままです",
              sentAt: "2026-12-28T05:00:00Z",
            },
          },
          {
            recordId: OTHER_HIDE_RECORD_ID,
            reason: "写真に別の商品が写っている",
            hiddenAt: "2026-12-29T00:15:00Z",
            fixReportedAt: null,
            unresolvedNote: null,
          },
        ],
      ],
      [
        OTHER_PRODUCT_ID,
        [
          {
            recordId: UNHIDE_RECORD_ID,
            reason: "別の商品の理由",
            hiddenAt: "2026-12-28T00:15:00Z",
            fixReportedAt: "2026-12-29T04:00:00Z",
            unresolvedNote: null,
          },
        ],
      ],
    ]);
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    // 形の違う id は、渡さない。
    expect(userRpc).toHaveBeenCalledWith("product_admin_list_open_hides", {
      p_product_ids: [PRODUCT_ID, OTHER_PRODUCT_ID],
    });
  });

  it("公開停止でないとき(行がない)は、空を返す", async () => {
    const { deps: d } = deps({ user: { data: [], error: null } });
    expect(
      (await listProductOpenHides(d, ACCESS_TOKEN, [PRODUCT_ID])).size,
    ).toBe(0);
  });

  it("商品を渡さないときと、形の違う id だけのときは、データベースを呼ばずに空を返す", async () => {
    const { deps: d, createUserClient } = deps();
    expect((await listProductOpenHides(d, ACCESS_TOKEN, [])).size).toBe(0);
    expect(
      (await listProductOpenHides(d, ACCESS_TOKEN, ["not-a-uuid"])).size,
    ).toBe(0);
    expect(createUserClient).not.toHaveBeenCalled();
  });

  it("呼び出しの誤りは、投げる", async () => {
    const { deps: d } = deps({
      user: { data: null, error: new Error("接続できない") },
    });
    await expect(
      listProductOpenHides(d, ACCESS_TOKEN, [PRODUCT_ID]),
    ).rejects.toThrow("接続できない");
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
            id: UNHIDE_RECORD_ID,
            hidden_record_id: HIDE_RECORD_ID,
            changed_at: "2026-12-27T03:00:00Z",
            action: "unhidden",
            reason: "直したことを確認した",
            changed_by_email: "owner@example.com",
          },
          {
            id: HIDE_RECORD_ID,
            hidden_record_id: null,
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
        // 解除の記録は、解除した「公開停止にした」記録を指す(画面で、その公開停止の下に示すため)。
        recordId: UNHIDE_RECORD_ID,
        hiddenRecordId: HIDE_RECORD_ID,
        changedAt: "2026-12-27T03:00:00Z",
        action: "unhidden",
        reason: "直したことを確認した",
        changedByEmail: "owner@example.com",
      },
      {
        recordId: HIDE_RECORD_ID,
        hiddenRecordId: null,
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

describe("listOwnProductOpenHides", () => {
  const owner = { accessToken: ACCESS_TOKEN, producerId: PRODUCER_ID };

  it("その人のアクセストークンで、自分の商品の記録を古い順に読み、商品ごとに、解除されていない公開停止の理由と日時を、すべて返す(FR-180)", async () => {
    const {
      deps: d,
      from,
      query,
      createUserClient,
    } = deps({
      user: [
        {
          data: [
            {
              id: HIDE_RECORD_ID,
              product_id: PRODUCT_ID,
              action: "hidden",
              reason: "解除された理由",
              changed_at: "2026-12-20T01:00:00Z",
              hidden_record_id: null,
              fix_reported_at: "2026-12-20T05:00:00Z",
            },
            {
              id: UNHIDE_RECORD_ID,
              product_id: PRODUCT_ID,
              action: "unhidden",
              reason: "直したことを確認した",
              changed_at: "2026-12-21T01:00:00Z",
              hidden_record_id: HIDE_RECORD_ID,
              fix_reported_at: null,
            },
            {
              id: OTHER_HIDE_RECORD_ID,
              product_id: PRODUCT_ID,
              action: "hidden",
              reason: "1件目の理由",
              changed_at: "2026-12-27T01:00:00Z",
              hidden_record_id: null,
              fix_reported_at: null,
            },
            {
              id: "70000000-0000-4000-8000-000000000004",
              product_id: OTHER_PRODUCT_ID,
              action: "hidden",
              reason: "別の商品の理由",
              changed_at: "2026-12-28T01:00:00Z",
              hidden_record_id: null,
              fix_reported_at: null,
            },
            {
              id: "70000000-0000-4000-8000-000000000005",
              product_id: PRODUCT_ID,
              action: "hidden",
              reason: "2件目の理由",
              changed_at: "2026-12-29T01:00:00Z",
              hidden_record_id: null,
              fix_reported_at: "2026-12-30T01:00:00Z",
            },
          ],
          error: null,
        },
        // 修正が済んでいないことを伝えた記録(古い順)。1件目の理由には2回伝えていて、あとの内容を示す。
        {
          data: [
            {
              hide_record_id: OTHER_HIDE_RECORD_ID,
              body: "前に伝えた内容",
              sent_at: "2026-12-27T05:00:00Z",
            },
            {
              hide_record_id: OTHER_HIDE_RECORD_ID,
              body: "最後に伝えた内容",
              sent_at: "2026-12-28T05:00:00Z",
            },
          ],
          error: null,
        },
      ],
    });
    const hides = await listOwnProductOpenHides(d, owner, [
      PRODUCT_ID,
      "not-a-uuid",
      OTHER_PRODUCT_ID,
    ]);
    // 解除された公開停止と、解除の記録の理由は、返さない。
    expect([...hides]).toEqual([
      [
        PRODUCT_ID,
        [
          {
            recordId: OTHER_HIDE_RECORD_ID,
            reason: "1件目の理由",
            hiddenAt: "2026-12-27T01:00:00Z",
            fixReportedAt: null,
            unresolvedNote: {
              body: "最後に伝えた内容",
              sentAt: "2026-12-28T05:00:00Z",
            },
          },
          {
            recordId: "70000000-0000-4000-8000-000000000005",
            reason: "2件目の理由",
            hiddenAt: "2026-12-29T01:00:00Z",
            fixReportedAt: "2026-12-30T01:00:00Z",
            unresolvedNote: null,
          },
        ],
      ],
      [
        OTHER_PRODUCT_ID,
        [
          {
            recordId: "70000000-0000-4000-8000-000000000004",
            reason: "別の商品の理由",
            hiddenAt: "2026-12-28T01:00:00Z",
            fixReportedAt: null,
            unresolvedNote: null,
          },
        ],
      ],
    ]);
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(from).toHaveBeenCalledWith("product_hide_records");
    expect(from).toHaveBeenCalledWith("product_hide_unresolved_notes");
    expect(query.order).toHaveBeenCalledWith("sent_at", { ascending: true });
    // 行ごとの決まりに任せず、生産者の id でも絞る。
    expect(query.eq).toHaveBeenCalledWith("producer_id", PRODUCER_ID);
    // 形の違う id は、渡さない。
    expect(query.in).toHaveBeenCalledWith("product_id", [
      PRODUCT_ID,
      OTHER_PRODUCT_ID,
    ]);
    expect(query.order).toHaveBeenCalledWith("changed_at", {
      ascending: true,
    });
  });

  it("商品を渡さないときと、形の違う id だけのときは、データベースを呼ばずに空を返す", async () => {
    const { deps: d, createUserClient } = deps();
    expect((await listOwnProductOpenHides(d, owner, [])).size).toBe(0);
    expect((await listOwnProductOpenHides(d, owner, ["x"])).size).toBe(0);
    expect(createUserClient).not.toHaveBeenCalled();
  });

  it("読み取りの誤りは、投げる", async () => {
    const { deps: d } = deps({
      user: { data: null, error: new Error("読めない") },
    });
    await expect(
      listOwnProductOpenHides(d, owner, [PRODUCT_ID]),
    ).rejects.toThrow("読めない");
    // 伝えた記録の読み取りの誤りも、投げる。
    const notesFailed = deps({
      user: [
        { data: [], error: null },
        { data: null, error: new Error("伝えた記録を読めない") },
      ],
    });
    await expect(
      listOwnProductOpenHides(notesFailed.deps, owner, [PRODUCT_ID]),
    ).rejects.toThrow("伝えた記録を読めない");
  });
});

describe("reportProductHideFix(FR-353)", () => {
  it("その人のアクセストークンで、商品の id と、画面が示していた公開停止の id(形の合うものだけ)を渡して、報告の関数を呼ぶ", async () => {
    const {
      deps: d,
      userRpc,
      createUserClient,
    } = deps({ user: { data: "reported", error: null } });
    expect(
      await reportProductHideFix(d, ACCESS_TOKEN, PRODUCT_ID, [
        HIDE_RECORD_ID,
        "not-a-uuid",
        OTHER_HIDE_RECORD_ID,
      ]),
    ).toBe("reported");
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(userRpc).toHaveBeenCalledWith("product_report_hide_fix", {
      p_product_id: PRODUCT_ID,
      p_shown_hide_ids: [HIDE_RECORD_ID, OTHER_HIDE_RECORD_ID],
    });
  });

  it.each(["not_hidden", "not_found", "not_producer"] as const)(
    "%s を、そのまま返す",
    async (status) => {
      const { deps: d } = deps({ user: { data: status, error: null } });
      expect(
        await reportProductHideFix(d, ACCESS_TOKEN, PRODUCT_ID, [
          HIDE_RECORD_ID,
        ]),
      ).toBe(status);
    },
  );

  it("形の違う商品の id は、データベースを呼ばずに not_found を返す", async () => {
    const { deps: d, createUserClient } = deps();
    expect(
      await reportProductHideFix(d, ACCESS_TOKEN, "x", [HIDE_RECORD_ID]),
    ).toBe("not_found");
    expect(createUserClient).not.toHaveBeenCalled();
  });

  it("知らない結果と、呼び出しの誤りは、投げる", async () => {
    const unknown = deps({ user: { data: "done", error: null } });
    await expect(
      reportProductHideFix(unknown.deps, ACCESS_TOKEN, PRODUCT_ID, []),
    ).rejects.toThrow("done");
    const failed = deps({ user: { data: null, error: new Error("呼べない") } });
    await expect(
      reportProductHideFix(failed.deps, ACCESS_TOKEN, PRODUCT_ID, []),
    ).rejects.toThrow("呼べない");
  });
});

describe("sendProductHideUnresolved(FR-354)", () => {
  const REPORTED_AT = "2026-12-29T03:00:00.123456+00:00";
  const send = (
    d: ProductHideDeps,
    overrides: {
      productId?: string;
      hideRecordId?: string;
      fixReportedAt?: string;
      body?: string;
    } = {},
  ) =>
    sendProductHideUnresolved(
      d,
      ACCESS_TOKEN,
      overrides.productId ?? PRODUCT_ID,
      overrides.hideRecordId ?? HIDE_RECORD_ID,
      overrides.fixReportedAt ?? REPORTED_AT,
      overrides.body ?? " 2枚目の写真が、\r\nまだ前のままです ",
    );

  it("この画面のセッション、商品、公開停止の記録、画面が示していた報告の日時、形を直した内容で、シークレットキーの関数を呼び、通知の id を返す", async () => {
    const { deps: d, rpc } = deps({ db: result("sent", [NOTIFICATION_ID]) });
    expect(await send(d)).toEqual({
      status: "sent",
      notificationIds: [NOTIFICATION_ID],
    });
    expect(rpc).toHaveBeenCalledWith("product_admin_send_hide_unresolved", {
      p_session_id: admin.sessionId,
      p_auth_user_id: admin.authUserId,
      p_product_id: PRODUCT_ID,
      p_hide_record_id: HIDE_RECORD_ID,
      p_fix_reported_at: REPORTED_AT,
      p_body: "2枚目の写真が、\nまだ前のままです",
    });
  });

  it("通知の id がない結果(null)は、空の並びにする", async () => {
    const { deps: d } = deps({ db: result("sent", null) });
    expect(await send(d)).toEqual({ status: "sent", notificationIds: [] });
  });

  it("ログインを終えた管理者の画面でないときは、データベースを呼ばずに断る", async () => {
    for (const account of [
      null,
      { ...admin, accountKind: "member" } as SignedInAccount,
    ]) {
      const { deps: d, rpc } = deps({ account });
      expect(await send(d)).toEqual({ status: "not_signed_in" });
      expect(rpc).not.toHaveBeenCalled();
    }
  });

  it("形の違う商品の id、空か長すぎる内容、日時として読めない報告の日時は、データベースを呼ばずに返す", async () => {
    const { deps: d, rpc } = deps();
    expect(await send(d, { productId: "x" })).toEqual({ status: "not_found" });
    expect(await send(d, { body: "  " })).toEqual({ status: "invalid_body" });
    expect(
      await send(d, { body: "あ".repeat(PRODUCT_HIDE_REASON_MAX_LENGTH + 1) }),
    ).toEqual({ status: "invalid_body" });
    expect(await send(d, { fixReportedAt: "きのう" })).toEqual({
      status: "report_changed",
    });
    expect(await send(d, { fixReportedAt: "" })).toEqual({
      status: "report_changed",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("形の違う公開停止の記録の id は、ない記録の id に置き換えて渡す", async () => {
    const { deps: d, rpc } = deps({ db: result("already_unhidden") });
    expect(await send(d, { hideRecordId: "x" })).toEqual({
      status: "already_unhidden",
    });
    expect(rpc).toHaveBeenCalledWith(
      "product_admin_send_hide_unresolved",
      expect.objectContaining({
        p_hide_record_id: "00000000-0000-0000-0000-000000000000",
      }),
    );
  });

  it.each([
    "already_unhidden",
    "not_reported",
    "report_changed",
    "removed",
    "invalid_body",
    "not_found",
  ] as const)("%s を、そのまま返す", async (status) => {
    const { deps: d } = deps({ db: result(status) });
    expect(await send(d)).toEqual({ status });
  });

  it("データベースの関数が、ログインを終えた管理者でないと断ったときは、not_signed_in を返す", async () => {
    const { deps: d } = deps({ db: result("rejected") });
    expect(await send(d)).toEqual({ status: "not_signed_in" });
  });

  it("知らない結果と、呼び出しの誤りは、投げる", async () => {
    const unknown = deps({ db: result("done") });
    await expect(send(unknown.deps)).rejects.toThrow("done");
    const failed = deps({ db: { data: null, error: new Error("呼べない") } });
    await expect(send(failed.deps)).rejects.toThrow("呼べない");
  });
});

describe("listOwnHiddenProducts(お知らせ)", () => {
  const owner = { accessToken: ACCESS_TOKEN, producerId: PRODUCER_ID };

  it("その人のアクセストークンで、自分の商品のうち、公開停止の商品の id と名前を、公開停止にした日時の古い順に読む", async () => {
    const {
      deps: d,
      from,
      query,
      createUserClient,
    } = deps({
      user: {
        data: [
          { id: PRODUCT_ID, name: "りんご 5kg", hidden_at: "2026-12-27" },
          { id: OTHER_PRODUCT_ID, name: null, hidden_at: "2026-12-28" },
        ],
        error: null,
      },
    });
    expect(await listOwnHiddenProducts(d, owner)).toEqual([
      { productId: PRODUCT_ID, name: "りんご 5kg" },
      { productId: OTHER_PRODUCT_ID, name: null },
    ]);
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(from).toHaveBeenCalledWith("products");
    expect(query.eq).toHaveBeenCalledWith("producer_id", PRODUCER_ID);
    expect(query.not).toHaveBeenCalledWith("hidden_at", "is", null);
    expect(query.order).toHaveBeenCalledWith("hidden_at", { ascending: true });
  });

  it("読み取りの誤りは、投げる", async () => {
    const { deps: d } = deps({
      user: { data: null, error: new Error("読めない") },
    });
    await expect(listOwnHiddenProducts(d, owner)).rejects.toThrow("読めない");
  });
});

describe("listFixReportedProducts と countFixReportedProducts(FR-136)", () => {
  it("その人のアクセストークンで、修正の報告があった商品を読む関数を呼び、画面に並べる項目と、全体の件数にする", async () => {
    const {
      deps: d,
      userRpc,
      createUserClient,
    } = deps({
      user: {
        data: [
          {
            id: PRODUCT_ID,
            producer_id: PRODUCER_ID,
            producer_name: null,
            producer_removed: false,
            name: "りんご 5kg",
            photo_path: null,
            status: "archived",
            sales_stopped: true,
            stock: 3,
            hidden_at: "2026-12-27T00:15:00Z",
            edited_at: null,
            total_count: 21,
          },
          {
            id: OTHER_PRODUCT_ID,
            producer_id: PRODUCER_ID,
            producer_name: "森の家",
            producer_removed: false,
            name: "みかん",
            photo_path: "p/1.webp",
            status: "published",
            sales_stopped: false,
            stock: 0,
            hidden_at: "2026-12-28T00:15:00Z",
            edited_at: "2026-12-29T00:15:00Z",
            total_count: 21,
          },
        ],
        error: null,
      },
    });
    expect(await listFixReportedProducts(d, ACCESS_TOKEN)).toEqual({
      products: [
        {
          productId: PRODUCT_ID,
          producerId: PRODUCER_ID,
          producerName: null,
          producerRemoved: false,
          name: "りんご 5kg",
          photoPath: null,
          status: "archived",
          salesStopped: true,
          stock: 3,
          hiddenAt: "2026-12-27T00:15:00Z",
          editedAt: null,
        },
        {
          productId: OTHER_PRODUCT_ID,
          producerId: PRODUCER_ID,
          producerName: "森の家",
          producerRemoved: false,
          name: "みかん",
          photoPath: "p/1.webp",
          status: "published",
          salesStopped: false,
          stock: 0,
          hiddenAt: "2026-12-28T00:15:00Z",
          editedAt: "2026-12-29T00:15:00Z",
        },
      ],
      total: 21,
    });
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(userRpc).toHaveBeenCalledWith("product_admin_list_fix_reported", {
      p_limit: ADMIN_PRODUCTS_PAGE_SIZE,
      p_offset: 0,
    });
  });

  it("行がないときは、空の一覧と、0件を返す。読み取りの誤りは、投げる", async () => {
    const empty = deps({ user: { data: [], error: null } });
    expect(await listFixReportedProducts(empty.deps, ACCESS_TOKEN)).toEqual({
      products: [],
      total: 0,
    });
    const failed = deps({ user: { data: null, error: new Error("読めない") } });
    await expect(
      listFixReportedProducts(failed.deps, ACCESS_TOKEN),
    ).rejects.toThrow("読めない");
  });

  it("件数は、その人のアクセストークンで、件数の関数を呼んで返す。読み取りの誤りは、投げる", async () => {
    const {
      deps: d,
      userRpc,
      createUserClient,
    } = deps({ user: { data: 2, error: null } });
    expect(await countFixReportedProducts(d, ACCESS_TOKEN)).toBe(2);
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(userRpc).toHaveBeenCalledWith("product_admin_count_fix_reported");
    const failed = deps({ user: { data: null, error: new Error("読めない") } });
    await expect(
      countFixReportedProducts(failed.deps, ACCESS_TOKEN),
    ).rejects.toThrow("読めない");
  });
});

describe("getProductHideUnresolvedRecipient(IF-113)", () => {
  function noteDeps(record: Result, recipient: { to: string } | null) {
    const query = {
      select: vi.fn(() => query),
      eq: vi.fn(() => query),
      maybeSingle: vi.fn(async () => record),
    };
    const from = vi.fn(() => query);
    const getProducerRecipient = vi.fn(async () => recipient);
    return {
      deps: { db: { from }, getProducerRecipient } as unknown as Parameters<
        typeof getProductHideUnresolvedRecipient
      >[0],
      from,
      query,
      getProducerRecipient,
    };
  }
  const record = {
    body: "2枚目の写真が、まだ前のままです",
    product_id: PRODUCT_ID,
    product_name: "りんご 5kg",
    producer_id: PRODUCER_ID,
    product_hide_records: { reason: "写真が、ほかのサイトの写真と同じです" },
  };

  it("通知の id で記録を読み、生産者の宛先と、記録したときの商品の名前、その公開停止の理由、内容を返す", async () => {
    const fake = noteDeps(
      { data: record, error: null },
      { to: "p1@example.com" },
    );
    expect(
      await getProductHideUnresolvedRecipient(fake.deps, NOTIFICATION_ID),
    ).toEqual({
      to: "p1@example.com",
      productId: PRODUCT_ID,
      productName: "りんご 5kg",
      reason: "写真が、ほかのサイトの写真と同じです",
      body: "2枚目の写真が、まだ前のままです",
    });
    expect(fake.from).toHaveBeenCalledWith("product_hide_unresolved_notes");
    expect(fake.query.eq).toHaveBeenCalledWith(
      "notification_id",
      NOTIFICATION_ID,
    );
    expect(fake.getProducerRecipient).toHaveBeenCalledWith(PRODUCER_ID);
  });

  it("記録がないときと、公開停止の記録を読めないときは、宛先を読まずに null を返す", async () => {
    for (const data of [null, { ...record, product_hide_records: null }]) {
      const fake = noteDeps({ data, error: null }, { to: "p1@example.com" });
      expect(
        await getProductHideUnresolvedRecipient(fake.deps, NOTIFICATION_ID),
      ).toBeNull();
      expect(fake.getProducerRecipient).not.toHaveBeenCalled();
    }
  });

  it("宛先を読めないとき(退会した会員)は、null を返す。読み取りの誤りは、投げる", async () => {
    const withdrawn = noteDeps({ data: record, error: null }, null);
    expect(
      await getProductHideUnresolvedRecipient(withdrawn.deps, NOTIFICATION_ID),
    ).toBeNull();
    const failed = noteDeps(
      { data: null, error: new Error("読めない") },
      { to: "p1@example.com" },
    );
    await expect(
      getProductHideUnresolvedRecipient(failed.deps, NOTIFICATION_ID),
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
    open_hides_after: 1,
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
      openHidesAfter: 1,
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

  it.each([
    ["hidden", 3],
    ["unhidden", 2],
    ["unhidden", 0],
  ] as const)(
    "%s の記録の、操作のあとの、解除されていない公開停止の件数(%i)を返す(追加か、残りがあるかを、通知に書くため)",
    async (action, openHidesAfter) => {
      const fake = noticeDeps(
        {
          data: {
            ...hiddenRecord,
            action,
            restored_status: action === "unhidden" ? "published" : null,
            restored_sales_stopped: action === "unhidden" ? false : null,
            open_hides_after: openHidesAfter,
          },
          error: null,
        },
        { to: "p1@example.com" },
      );
      expect(
        await getProductHideNoticeRecipient(fake.deps, NOTIFICATION_ID),
      ).toMatchObject({ action, openHidesAfter });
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
