import { describe, expect, it, vi } from "vitest";

import type { SignedInAccount } from "@/modules/account";

import {
  ADMIN_PRODUCT_CHECK_LIST_SIZE,
  checkProduct,
  closeProductNote,
  countProductChecks,
  getProductAdminNoteRecipient,
  getProductCheckState,
  listNotedProducts,
  listOwnNotedProducts,
  listOwnProductNotes,
  listUncheckedProducts,
  normalizeProductAdminNote,
  PRODUCT_ADMIN_NOTE_MAX_LENGTH,
  type ProductCheckDeps,
  sendProductNote,
} from "./product-check";

// 管理者が、新しく公開した商品を確認し、気づいた点を生産者に伝える操作(SCR-049。Issue #466)の分岐を確かめる。
// データベースを置き換え、データベースの関数が返した結果を、画面に返す結果へ分ける処理を、1つずつ確かめる。
// データベースの関数が、実際にその結果を返すこと(管理者だけが変えられること、記録と通知が書かれること、読める範囲)は、
// pgTAP のテスト(supabase/tests/database/product_admin_checks.test.sql)で確かめている。

const PRODUCT_ID = "50000000-0000-4000-8000-000000000001";
const OTHER_PRODUCT_ID = "50000000-0000-4000-8000-000000000002";
const PRODUCER_ID = "30000000-0000-4000-8000-000000000001";
const NOTIFICATION_ID = "60000000-0000-4000-8000-000000000001";
const NOTE_ID = "70000000-0000-4000-8000-000000000001";
const OTHER_NOTE_ID = "70000000-0000-4000-8000-000000000002";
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
  // 問い合わせは、最後に await したときに結果を返す(then)。条件を足す関数は、同じものを返す。
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    is: vi.fn(() => query),
    in: vi.fn(() => query),
    order: vi.fn(nextUser),
    maybeSingle: vi.fn(nextUser),
    then: (resolve: (value: unknown) => unknown, reject: () => unknown) =>
      nextUser().then(resolve, reject),
  };
  const userRpc = vi.fn(nextUser);
  const from = vi.fn(() => query);
  const createUserClient = vi.fn(() => ({ rpc: userRpc, from }));
  const d = {
    db: { rpc, from },
    createUserClient,
    getSignedInAccount: vi.fn(async () =>
      options.account === undefined ? admin : options.account,
    ),
  } as unknown as ProductCheckDeps;
  return { deps: d, rpc, userRpc, from, query, createUserClient };
}

const text = (data: string) => ({ data, error: null });
const noteResult = (status: string, ids: string[] | null = []) => ({
  data: { status, notification_ids: ids },
  error: null,
});

describe("normalizeProductAdminNote", () => {
  it("前後の空白を除き、送るときに CRLF になった改行を LF にそろえる", () => {
    expect(normalizeProductAdminNote("  1行目\r\n2行目\n ")).toBe(
      "1行目\n2行目",
    );
  });

  it("空と、空白だけの内容は、受け付けない", () => {
    expect(normalizeProductAdminNote("")).toBeNull();
    expect(normalizeProductAdminNote(" \r\n ")).toBeNull();
  });

  it("上限の長さちょうどは受け付け(改行は1文字、サロゲートペアは1文字)、超えると断る", () => {
    const max = PRODUCT_ADMIN_NOTE_MAX_LENGTH;
    expect(max).toBe(500);
    expect(normalizeProductAdminNote("あ".repeat(max))).toHaveLength(max);
    expect(
      normalizeProductAdminNote(`${"𠮷".repeat(max - 2)}\r\nあ`),
    ).not.toBeNull();
    expect(normalizeProductAdminNote("あ".repeat(max + 1))).toBeNull();
  });
});

// 3つの書き込みに共通の、呼ぶ前の確かめ。
describe.each([
  [
    "checkProduct",
    (d: ProductCheckDeps, productId: string) =>
      checkProduct(d, ACCESS_TOKEN, productId),
  ],
  [
    "sendProductNote",
    (d: ProductCheckDeps, productId: string) =>
      sendProductNote(d, ACCESS_TOKEN, productId, "内容"),
  ],
  [
    "closeProductNote",
    (d: ProductCheckDeps, productId: string) =>
      closeProductNote(d, ACCESS_TOKEN, productId, NOTE_ID),
  ],
] as const)("%s の、呼ぶ前の確かめ", (_name, operation) => {
  it("ログインを終えた画面でないときは、データベースを呼ばずに断る", async () => {
    const { deps: d, rpc } = deps({ account: null });
    expect(await operation(d, PRODUCT_ID)).toEqual({ status: "not_signed_in" });
    expect(d.getSignedInAccount).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("会員(生産者の本人を含む)の画面からは、データベースを呼ばずに断る", async () => {
    const { deps: d, rpc } = deps({
      account: { ...admin, accountKind: "member" },
    });
    expect(await operation(d, PRODUCT_ID)).toEqual({ status: "not_signed_in" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("商品の id の形が違うときは、データベースを呼ばずに、見つからないと返す", async () => {
    const { deps: d, rpc } = deps();
    expect(await operation(d, "1 or 1=1")).toEqual({ status: "not_found" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("データベースの誤りは、そのまま投げる", async () => {
    const error = new Error("データベースに接続できない");
    const { deps: d } = deps({ db: { data: null, error } });
    await expect(operation(d, PRODUCT_ID)).rejects.toBe(error);
  });
});

describe("checkProduct", () => {
  it("この画面のセッションと、商品の id を渡して、確認済みにする関数を呼ぶ", async () => {
    const { deps: d, rpc } = deps({ db: text("checked") });
    expect(await checkProduct(d, ACCESS_TOKEN, PRODUCT_ID)).toEqual({
      status: "checked",
    });
    expect(rpc).toHaveBeenCalledWith("product_admin_check", {
      p_session_id: admin.sessionId,
      p_auth_user_id: admin.authUserId,
      p_product_id: PRODUCT_ID,
    });
  });

  it.each([
    ["already_checked", "already_checked"],
    ["not_found", "not_found"],
    // 下書きは、管理者が読めない商品のため、記録にない商品と同じに扱う。
    ["not_published", "not_found"],
    ["rejected", "not_signed_in"],
  ])("データベースが %s を返したら、%s を返す", async (returned, status) => {
    const { deps: d } = deps({ db: text(returned) });
    expect(await checkProduct(d, ACCESS_TOKEN, PRODUCT_ID)).toEqual({ status });
  });

  it("知らない結果は、誤りにする", async () => {
    const { deps: d } = deps({ db: text("unknown") });
    await expect(checkProduct(d, ACCESS_TOKEN, PRODUCT_ID)).rejects.toThrow(
      "unknown",
    );
  });
});

describe("sendProductNote", () => {
  it("内容の形を直してから、伝える関数を呼び、通知の id を返す", async () => {
    const { deps: d, rpc } = deps({
      db: noteResult("sent", [NOTIFICATION_ID]),
    });
    expect(
      await sendProductNote(d, ACCESS_TOKEN, PRODUCT_ID, "  1行目\r\n2行目 "),
    ).toEqual({ status: "sent", notificationIds: [NOTIFICATION_ID] });
    expect(rpc).toHaveBeenCalledWith("product_admin_send_note", {
      p_session_id: admin.sessionId,
      p_auth_user_id: admin.authUserId,
      p_product_id: PRODUCT_ID,
      p_body: "1行目\n2行目",
    });
  });

  it("通知の id が空で返っても、伝えた結果を返す", async () => {
    const { deps: d } = deps({ db: noteResult("sent", null) });
    expect(await sendProductNote(d, ACCESS_TOKEN, PRODUCT_ID, "内容")).toEqual({
      status: "sent",
      notificationIds: [],
    });
  });

  it.each([[""], ["   "], ["あ".repeat(501)]])(
    "内容が空か、長すぎるときは、データベースを呼ばずに断る",
    async (body) => {
      const { deps: d, rpc } = deps();
      expect(await sendProductNote(d, ACCESS_TOKEN, PRODUCT_ID, body)).toEqual({
        status: "invalid_body",
      });
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["already_open", "already_open"],
    ["invalid_body", "invalid_body"],
    ["not_found", "not_found"],
    ["not_published", "not_published"],
    ["hidden", "hidden"],
    ["removed", "removed"],
    ["rejected", "not_signed_in"],
  ])("データベースが %s を返したら、%s を返す", async (returned, status) => {
    const { deps: d } = deps({ db: noteResult(returned) });
    expect(await sendProductNote(d, ACCESS_TOKEN, PRODUCT_ID, "内容")).toEqual({
      status,
    });
  });

  it("知らない結果は、誤りにする", async () => {
    const { deps: d } = deps({ db: noteResult("unknown") });
    await expect(
      sendProductNote(d, ACCESS_TOKEN, PRODUCT_ID, "内容"),
    ).rejects.toThrow("unknown");
  });
});

describe("closeProductNote", () => {
  it("この画面のセッション、商品の id、画面が示していた気づいた点の id を渡して、終える関数を呼ぶ", async () => {
    const { deps: d, rpc } = deps({ db: text("closed") });
    expect(
      await closeProductNote(d, ACCESS_TOKEN, PRODUCT_ID, NOTE_ID),
    ).toEqual({
      status: "closed",
    });
    expect(rpc).toHaveBeenCalledWith("product_admin_close_note", {
      p_session_id: admin.sessionId,
      p_auth_user_id: admin.authUserId,
      p_product_id: PRODUCT_ID,
      p_note_id: NOTE_ID,
    });
  });

  it.each([[""], ["x"], ["1 or 1=1"]])(
    "気づいた点の id の形が違うときは、データベースを呼ばずに、終えていない気づいた点でないと返す",
    async (noteId) => {
      const { deps: d, rpc } = deps();
      expect(
        await closeProductNote(d, ACCESS_TOKEN, PRODUCT_ID, noteId),
      ).toEqual({ status: "not_open" });
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["not_open", "not_open"],
    ["not_found", "not_found"],
    ["rejected", "not_signed_in"],
  ])("データベースが %s を返したら、%s を返す", async (returned, status) => {
    const { deps: d } = deps({ db: text(returned) });
    expect(
      await closeProductNote(d, ACCESS_TOKEN, PRODUCT_ID, NOTE_ID),
    ).toEqual({
      status,
    });
  });

  it("知らない結果は、誤りにする", async () => {
    const { deps: d } = deps({ db: text("unknown") });
    await expect(
      closeProductNote(d, ACCESS_TOKEN, PRODUCT_ID, NOTE_ID),
    ).rejects.toThrow("unknown");
  });
});

describe("listUncheckedProducts", () => {
  it("その人のセッションで読み、並べる上限の件数を渡して、全体の件数とともに返す", async () => {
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
            name: "とうもろこし",
            photo_path: null,
            sales_stopped: false,
            stock: 3,
            published_at: "2026-12-28T00:00:00Z",
            total_count: 7,
          },
        ],
        error: null,
      },
    });
    expect(await listUncheckedProducts(d, ACCESS_TOKEN)).toEqual({
      products: [
        {
          productId: PRODUCT_ID,
          producerId: PRODUCER_ID,
          producerName: null,
          name: "とうもろこし",
          photoPath: null,
          salesStopped: false,
          stock: 3,
          publishedAt: "2026-12-28T00:00:00Z",
        },
      ],
      total: 7,
    });
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(userRpc).toHaveBeenCalledWith("product_admin_list_unchecked", {
      p_limit: ADMIN_PRODUCT_CHECK_LIST_SIZE,
      p_offset: 0,
    });
  });

  it("行がないときは、0件を返す。誤りは、そのまま投げる", async () => {
    const empty = deps({ user: { data: [], error: null } });
    expect(await listUncheckedProducts(empty.deps, ACCESS_TOKEN)).toEqual({
      products: [],
      total: 0,
    });
    const error = new Error("読めない");
    const failing = deps({ user: { data: null, error } });
    await expect(
      listUncheckedProducts(failing.deps, ACCESS_TOKEN),
    ).rejects.toBe(error);
  });
});

describe("listNotedProducts", () => {
  const row = {
    id: PRODUCT_ID,
    producer_id: PRODUCER_ID,
    producer_name: "見本農園",
    producer_removed: false,
    name: "たまご",
    photo_path: "a/b.jpg",
    status: "published",
    sales_stopped: false,
    stock: 3,
    hidden_at: null,
    body: "内容",
    sent_at: "2026-12-26T00:00:00Z",
    edited_at: null,
    total_count: 2,
  };

  it("伝えた内容、伝えた日時、生産者が変えた日時を、全体の件数とともに返す", async () => {
    const { deps: d, userRpc } = deps({
      user: {
        data: [
          row,
          {
            ...row,
            id: OTHER_PRODUCT_ID,
            status: "archived",
            hidden_at: "2026-12-27T00:00:00Z",
            edited_at: "2026-12-27T01:00:00Z",
          },
        ],
        error: null,
      },
    });
    const page = await listNotedProducts(d, ACCESS_TOKEN);
    expect(page.total).toBe(2);
    expect(page.products[0]).toEqual({
      productId: PRODUCT_ID,
      producerId: PRODUCER_ID,
      producerName: "見本農園",
      producerRemoved: false,
      name: "たまご",
      photoPath: "a/b.jpg",
      status: "published",
      salesStopped: false,
      stock: 3,
      hiddenAt: null,
      body: "内容",
      sentAt: "2026-12-26T00:00:00Z",
      editedAt: null,
    });
    expect(page.products[1]).toMatchObject({
      status: "archived",
      hiddenAt: "2026-12-27T00:00:00Z",
      editedAt: "2026-12-27T01:00:00Z",
    });
    expect(userRpc).toHaveBeenCalledWith("product_admin_list_open_notes", {
      p_only_edited: false,
      p_limit: ADMIN_PRODUCT_CHECK_LIST_SIZE,
      p_offset: 0,
    });
  });

  it("onlyEdited を渡すと、生産者が変えた商品だけを読む", async () => {
    const { deps: d, userRpc } = deps({ user: { data: [], error: null } });
    await listNotedProducts(d, ACCESS_TOKEN, { onlyEdited: true });
    expect(userRpc).toHaveBeenCalledWith("product_admin_list_open_notes", {
      p_only_edited: true,
      p_limit: ADMIN_PRODUCT_CHECK_LIST_SIZE,
      p_offset: 0,
    });
  });

  it("行がないときは、0件を返す。誤りは、そのまま投げる", async () => {
    const empty = deps({ user: { data: [], error: null } });
    expect(await listNotedProducts(empty.deps, ACCESS_TOKEN)).toEqual({
      products: [],
      total: 0,
    });
    const error = new Error("読めない");
    const failing = deps({ user: { data: null, error } });
    await expect(listNotedProducts(failing.deps, ACCESS_TOKEN)).rejects.toBe(
      error,
    );
  });
});

describe("getProductCheckState", () => {
  it("確認した記録と、気づいた点の記録に分けて返す", async () => {
    const { deps: d, userRpc } = deps({
      user: {
        data: [
          {
            kind: "note",
            note_id: OTHER_NOTE_ID,
            recorded_at: "2026-12-27T00:00:00Z",
            recorded_by_email: "owner@example.com",
            body: "2回目",
            closed_at: null,
            closed_by_email: null,
            edited_at: "2026-12-28T00:00:00Z",
          },
          {
            kind: "note",
            note_id: NOTE_ID,
            recorded_at: "2026-12-26T00:00:00Z",
            recorded_by_email: null,
            body: "1回目",
            closed_at: "2026-12-26T12:00:00Z",
            closed_by_email: "staff@example.com",
            edited_at: null,
          },
          {
            kind: "check",
            note_id: null,
            recorded_at: "2026-12-26T00:00:00Z",
            recorded_by_email: null,
            body: null,
            closed_at: null,
            closed_by_email: null,
            edited_at: null,
          },
        ],
        error: null,
      },
    });
    expect(await getProductCheckState(d, ACCESS_TOKEN, PRODUCT_ID)).toEqual({
      check: { checkedAt: "2026-12-26T00:00:00Z", checkedByEmail: null },
      notes: [
        {
          noteId: OTHER_NOTE_ID,
          sentAt: "2026-12-27T00:00:00Z",
          sentByEmail: "owner@example.com",
          body: "2回目",
          closedAt: null,
          closedByEmail: null,
          editedAt: "2026-12-28T00:00:00Z",
        },
        {
          noteId: NOTE_ID,
          sentAt: "2026-12-26T00:00:00Z",
          sentByEmail: null,
          body: "1回目",
          closedAt: "2026-12-26T12:00:00Z",
          closedByEmail: "staff@example.com",
          editedAt: null,
        },
      ],
    });
    expect(userRpc).toHaveBeenCalledWith("product_admin_list_check_records", {
      p_product_id: PRODUCT_ID,
    });
  });

  it("記録がないときは、まだ確認していない状態を返す", async () => {
    const { deps: d } = deps({ user: { data: [], error: null } });
    expect(await getProductCheckState(d, ACCESS_TOKEN, PRODUCT_ID)).toEqual({
      check: null,
      notes: [],
    });
  });

  it("商品の id の形が違うときは、データベースを呼ばない", async () => {
    const { deps: d, createUserClient } = deps();
    expect(await getProductCheckState(d, ACCESS_TOKEN, "x")).toEqual({
      check: null,
      notes: [],
    });
    expect(createUserClient).not.toHaveBeenCalled();
  });

  it("知らない種類の記録と、データベースの誤りは、誤りにする", async () => {
    const unknown = deps({
      user: { data: [{ kind: "other", recorded_at: "x" }], error: null },
    });
    await expect(
      getProductCheckState(unknown.deps, ACCESS_TOKEN, PRODUCT_ID),
    ).rejects.toThrow("other");
    const error = new Error("読めない");
    const failing = deps({ user: { data: null, error } });
    await expect(
      getProductCheckState(failing.deps, ACCESS_TOKEN, PRODUCT_ID),
    ).rejects.toBe(error);
  });
});

describe("countProductChecks", () => {
  it("まだ確認していない商品の数と、生産者が編集した商品の数を返す", async () => {
    const { deps: d, userRpc } = deps({
      user: { data: [{ unchecked: 3, notes_edited: 1 }], error: null },
    });
    expect(await countProductChecks(d, ACCESS_TOKEN)).toEqual({
      unchecked: 3,
      notesEdited: 1,
    });
    expect(userRpc).toHaveBeenCalledWith("product_admin_count_checks");
  });

  it("行がないときは、どちらも 0 を返す。誤りは、そのまま投げる", async () => {
    const empty = deps({ user: { data: [], error: null } });
    expect(await countProductChecks(empty.deps, ACCESS_TOKEN)).toEqual({
      unchecked: 0,
      notesEdited: 0,
    });
    const error = new Error("読めない");
    const failing = deps({ user: { data: null, error } });
    await expect(countProductChecks(failing.deps, ACCESS_TOKEN)).rejects.toBe(
      error,
    );
  });
});

const owner = { accessToken: ACCESS_TOKEN, producerId: PRODUCER_ID };

describe("listOwnProductNotes", () => {
  it("その人のセッションで、生産者の id と、終えていない記録に絞って、古い順に読む", async () => {
    const {
      deps: d,
      from,
      query,
      createUserClient,
    } = deps({
      user: {
        data: [
          {
            product_id: PRODUCT_ID,
            body: "内容",
            sent_at: "2026-12-26T00:00:00Z",
          },
        ],
        error: null,
      },
    });
    expect(await listOwnProductNotes(d, owner)).toEqual([
      { productId: PRODUCT_ID, body: "内容", sentAt: "2026-12-26T00:00:00Z" },
    ]);
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(from).toHaveBeenCalledWith("product_admin_notes");
    expect(query.eq).toHaveBeenCalledWith("producer_id", PRODUCER_ID);
    expect(query.is).toHaveBeenCalledWith("closed_at", null);
    expect(query.in).not.toHaveBeenCalled();
    expect(query.order).toHaveBeenCalledWith("sent_at", { ascending: true });
  });

  it("商品の id を渡したときは、形の合う id だけで絞る", async () => {
    const { deps: d, query } = deps({ user: { data: [], error: null } });
    await listOwnProductNotes(d, owner, [PRODUCT_ID, "x"]);
    expect(query.in).toHaveBeenCalledWith("product_id", [PRODUCT_ID]);
  });

  it("渡した商品の id が1つもないときは、データベースを呼ばない", async () => {
    const { deps: d, createUserClient } = deps();
    expect(await listOwnProductNotes(d, owner, [])).toEqual([]);
    expect(await listOwnProductNotes(d, owner, ["x"])).toEqual([]);
    expect(createUserClient).not.toHaveBeenCalled();
  });

  it("データベースの誤りは、そのまま投げる", async () => {
    const error = new Error("読めない");
    const { deps: d } = deps({ user: { data: null, error } });
    await expect(listOwnProductNotes(d, owner)).rejects.toBe(error);
  });
});

describe("listOwnNotedProducts", () => {
  const notes = {
    data: [
      { product_id: PRODUCT_ID, body: "a", sent_at: "2026-12-26T00:00:00Z" },
      {
        product_id: OTHER_PRODUCT_ID,
        body: "b",
        sent_at: "2026-12-27T00:00:00Z",
      },
    ],
    error: null,
  };

  it("気づいた点が届いている商品を、今の名前とともに、伝えた日時の古い順に返す(内容は返さない)", async () => {
    const {
      deps: d,
      from,
      query,
    } = deps({
      user: [
        notes,
        {
          data: [
            { id: OTHER_PRODUCT_ID, name: "今の名前", hidden_at: null },
            { id: PRODUCT_ID, name: null, hidden_at: null },
          ],
          error: null,
        },
      ],
    });
    expect(await listOwnNotedProducts(d, owner)).toEqual([
      { productId: PRODUCT_ID, name: null, sentAt: "2026-12-26T00:00:00Z" },
      {
        productId: OTHER_PRODUCT_ID,
        name: "今の名前",
        sentAt: "2026-12-27T00:00:00Z",
      },
    ]);
    expect(from).toHaveBeenLastCalledWith("products");
    expect(query.eq).toHaveBeenLastCalledWith("producer_id", PRODUCER_ID);
    expect(query.in).toHaveBeenLastCalledWith("id", [
      PRODUCT_ID,
      OTHER_PRODUCT_ID,
    ]);
  });

  it("管理者が公開停止にしている商品と、読めなかった商品は、返さない", async () => {
    const { deps: d } = deps({
      user: [
        notes,
        {
          data: [
            {
              id: PRODUCT_ID,
              name: "公開停止",
              hidden_at: "2026-12-27T00:00:00Z",
            },
          ],
          error: null,
        },
      ],
    });
    expect(await listOwnNotedProducts(d, owner)).toEqual([]);
  });

  it("届いていないときは、商品を読まない", async () => {
    const { deps: d, from } = deps({ user: [{ data: [], error: null }] });
    expect(await listOwnNotedProducts(d, owner)).toEqual([]);
    expect(from).toHaveBeenCalledTimes(1);
  });

  it("商品を読むときの誤りは、そのまま投げる", async () => {
    const error = new Error("読めない");
    const { deps: d } = deps({ user: [notes, { data: null, error }] });
    await expect(listOwnNotedProducts(d, owner)).rejects.toBe(error);
  });
});

describe("getProductAdminNoteRecipient", () => {
  const record = {
    body: "内容",
    product_id: PRODUCT_ID,
    product_name: "伝えたときの名前",
    producer_id: PRODUCER_ID,
  };

  function recipientDeps(found: Result, to: { to: string } | null) {
    const { deps: d, from, query } = deps({ user: found });
    const getProducerRecipient = vi.fn(async () => to);
    return {
      deps: { db: d.db, getProducerRecipient },
      from,
      query,
      getProducerRecipient,
    };
  }

  it("通知の id で記録を読み、生産者のメールアドレスと、記録したときの商品の名前と内容を返す", async () => {
    const r = recipientDeps(
      { data: record, error: null },
      { to: "p1@example.com" },
    );
    expect(await getProductAdminNoteRecipient(r.deps, NOTIFICATION_ID)).toEqual(
      {
        to: "p1@example.com",
        productId: PRODUCT_ID,
        productName: "伝えたときの名前",
        body: "内容",
      },
    );
    expect(r.from).toHaveBeenCalledWith("product_admin_notes");
    expect(r.query.eq).toHaveBeenCalledWith("notification_id", NOTIFICATION_ID);
    expect(r.getProducerRecipient).toHaveBeenCalledWith(PRODUCER_ID);
  });

  it("記録がないときと、生産者のメールアドレスを読めないときは、null を返す", async () => {
    const missing = recipientDeps({ data: null, error: null }, { to: "x" });
    expect(
      await getProductAdminNoteRecipient(missing.deps, NOTIFICATION_ID),
    ).toBeNull();
    expect(missing.getProducerRecipient).not.toHaveBeenCalled();
    const withdrawn = recipientDeps({ data: record, error: null }, null);
    expect(
      await getProductAdminNoteRecipient(withdrawn.deps, NOTIFICATION_ID),
    ).toBeNull();
  });

  it("データベースの誤りは、そのまま投げる", async () => {
    const error = new Error("読めない");
    const r = recipientDeps({ data: null, error }, { to: "x" });
    await expect(
      getProductAdminNoteRecipient(r.deps, NOTIFICATION_ID),
    ).rejects.toBe(error);
  });
});
