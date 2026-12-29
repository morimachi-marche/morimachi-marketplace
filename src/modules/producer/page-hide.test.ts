import { describe, expect, it, vi } from "vitest";

import type { SignedInAccount } from "@/modules/account";

import {
  hidePage,
  listOwnPageOpenHides,
  listPageHideRecords,
  listPageOpenHides,
  normalizePageHideReason,
  PAGE_HIDE_REASON_MAX_LENGTH,
  type PageHideDeps,
  reportPageHideFix,
  sendPageHideUnresolved,
  toMissingPublishFields,
  unhidePage,
} from "./page-hide";

// 管理者が、生産者のページを公開停止にし、公開停止を解除する操作(SCR-048。FR-300〜FR-307)の分岐を確かめる。
// データベースを置き換え、データベースの関数が返した結果を、画面に返す結果へ分ける処理を、1つずつ確かめる。
// データベースの関数が、実際にその結果を返すこと(管理者だけが変えられること、状態、記録、通知が書かれること、読める範囲)は、
// pgTAP のテスト(supabase/tests/database/producer_page_hides.test.sql)で確かめている。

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
    order: vi.fn(nextUser),
  };
  const userRpc = vi.fn(nextUser);
  const from = vi.fn(() => query);
  const createUserClient = vi.fn(() => ({ rpc: userRpc, from }));
  const replaceHiddenPhotos = vi.fn(
    options.replaceHiddenPhotos ?? (async () => ({ replaced: 0, failed: 0 })),
  );
  const d = {
    db: { rpc },
    createUserClient,
    replaceHiddenPhotos,
    getSignedInAccount: vi.fn(async () =>
      options.account === undefined ? admin : options.account,
    ),
  } as unknown as PageHideDeps;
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

describe("normalizePageHideReason", () => {
  it("前後の空白を除き、送るときに CRLF になった改行を LF にそろえる", () => {
    expect(normalizePageHideReason("  1行目\r\n2行目\n ")).toBe("1行目\n2行目");
  });

  it("空と、空白だけの理由は、受け付けない(FR-300)", () => {
    expect(normalizePageHideReason("")).toBeNull();
    expect(normalizePageHideReason(" \r\n ")).toBeNull();
  });

  it("上限の長さちょうどは受け付け(改行は1文字、サロゲートペアは1文字)、超えると断る", () => {
    const max = PAGE_HIDE_REASON_MAX_LENGTH;
    expect(normalizePageHideReason("あ".repeat(max))).toHaveLength(max);
    expect(
      normalizePageHideReason(`${"𠮷".repeat(max - 2)}\r\nあ`),
    ).not.toBeNull();
    expect(normalizePageHideReason("あ".repeat(max + 1))).toBeNull();
  });
});

// 解除の画面が示していた公開停止の記録の id を添えて、解除する(2つの操作を、同じ形で確かめるため)。
function unhideShown(
  d: PageHideDeps,
  accessToken: string,
  id: string,
  reason: string,
) {
  return unhidePage(d, accessToken, id, HIDE_RECORD_ID, reason);
}

describe.each([
  ["hidePage", hidePage, "producer_admin_hide_page", "hidden"],
  ["unhidePage", unhideShown, "producer_admin_unhide_page", "unhidden"],
] as const)("%s", (_name, operation, functionName, done) => {
  it("ログインを終えた画面でないときは、データベースを呼ばずに断る", async () => {
    const { deps: d, rpc } = deps({ account: null });

    expect(await operation(d, ACCESS_TOKEN, PRODUCER_ID, "理由")).toEqual({
      status: "not_signed_in",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("会員(生産者の本人を含む)の画面からは、データベースを呼ばずに断る(FR-304)", async () => {
    const { deps: d, rpc } = deps({
      account: { ...admin, accountKind: "member" },
    });

    expect(await operation(d, ACCESS_TOKEN, PRODUCER_ID, "理由")).toEqual({
      status: "not_signed_in",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("形の違う生産者の id は、データベースを呼ばずに not_found を返す", async () => {
    const { deps: d, rpc } = deps();

    expect(await operation(d, ACCESS_TOKEN, "not-a-uuid", "理由")).toEqual({
      status: "not_found",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("理由が空か、長すぎるときは、データベースを呼ばずに invalid_reason を返す(FR-300、FR-304)", async () => {
    const { deps: d, rpc } = deps();

    expect(await operation(d, ACCESS_TOKEN, PRODUCER_ID, "  ")).toEqual({
      status: "invalid_reason",
    });
    expect(
      await operation(
        d,
        ACCESS_TOKEN,
        PRODUCER_ID,
        "あ".repeat(PAGE_HIDE_REASON_MAX_LENGTH + 1),
      ),
    ).toEqual({ status: "invalid_reason" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("この画面のセッション、生産者の id、形を直した理由で、シークレットキーの関数を呼び、変えたときは、通知の id を返す", async () => {
    const { deps: d, rpc } = deps({ db: result(done, [NOTIFICATION_ID]) });

    expect(
      await operation(d, ACCESS_TOKEN, PRODUCER_ID, " 1行目\r\n2行目 "),
    ).toEqual({ status: done, notificationIds: [NOTIFICATION_ID] });
    expect(d.getSignedInAccount).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(rpc).toHaveBeenCalledWith(functionName, {
      p_session_id: admin.sessionId,
      p_auth_user_id: admin.authUserId,
      p_producer_id: PRODUCER_ID,
      p_reason: "1行目\n2行目",
      // 解除するときだけ、画面が示していた公開停止の記録の id を渡す(Issue #490)。
      ...(done === "unhidden" ? { p_hide_record_id: HIDE_RECORD_ID } : {}),
    });
  });

  it("通知の id がない結果(null)は、空の並びにする", async () => {
    const { deps: d } = deps({ db: result(done, null) });

    expect(await operation(d, ACCESS_TOKEN, PRODUCER_ID, "理由")).toEqual({
      status: done,
      notificationIds: [],
    });
  });

  it("データベースの関数が、ログインを終えた管理者でないと断ったときは、not_signed_in を返す(SYS-018)", async () => {
    const { deps: d } = deps({ db: result("rejected") });

    expect(await operation(d, ACCESS_TOKEN, PRODUCER_ID, "理由")).toEqual({
      status: "not_signed_in",
    });
  });

  it.each(["invalid_reason", "not_found"] as const)(
    "データベースの関数の %s は、そのまま返す",
    async (status) => {
      const { deps: d } = deps({ db: result(status) });

      expect(await operation(d, ACCESS_TOKEN, PRODUCER_ID, "理由")).toEqual({
        status,
      });
    },
  );

  it("知らない結果と、呼び出しの誤りは、投げる", async () => {
    await expect(
      operation(
        deps({ db: result("something") }).deps,
        ACCESS_TOKEN,
        PRODUCER_ID,
        "理由",
      ),
    ).rejects.toThrow("結果が分かりません");
    const error = new Error("データベースに接続できない");
    await expect(
      operation(
        deps({ db: { data: null, error } }).deps,
        ACCESS_TOKEN,
        PRODUCER_ID,
        "理由",
      ),
    ).rejects.toBe(error);
  });
});

describe("公開停止にしたページの画像の置き換え(FR-301)", () => {
  it("公開停止にしたら、その生産者の画像を、前の URL で読めなくする処理を呼ぶ", async () => {
    const { deps: d, replaceHiddenPhotos } = deps({
      db: result("hidden", [NOTIFICATION_ID]),
    });

    await hidePage(d, ACCESS_TOKEN, PRODUCER_ID, "理由");

    expect(replaceHiddenPhotos).toHaveBeenCalledTimes(1);
    expect(replaceHiddenPhotos).toHaveBeenCalledWith(PRODUCER_ID);
  });

  it("画像の置き換えが失敗しても、公開停止にした結果と通知の id は、そのまま返す(残りは、5分ごとの処理が置き換える)", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const { deps: d } = deps({
      db: result("hidden", [NOTIFICATION_ID]),
      replaceHiddenPhotos: async () => {
        throw new Error("ファイルの保存に接続できない");
      },
    });

    expect(await hidePage(d, ACCESS_TOKEN, PRODUCER_ID, "理由")).toEqual({
      status: "hidden",
      notificationIds: [NOTIFICATION_ID],
    });
    expect(logged).toHaveBeenCalledTimes(1);
    logged.mockRestore();
  });

  it("公開停止のページに、公開停止を追加したとき(hide_added)は、通知の id を返し、画像は置き換えない(公開されていたことがある画像は、最初の公開停止で置き換えてある)", async () => {
    const { deps: d, replaceHiddenPhotos } = deps({
      db: result("hide_added", [NOTIFICATION_ID]),
    });

    expect(await hidePage(d, ACCESS_TOKEN, PRODUCER_ID, "別の理由")).toEqual({
      status: "hide_added",
      notificationIds: [NOTIFICATION_ID],
    });
    expect(replaceHiddenPhotos).not.toHaveBeenCalled();
  });

  it.each(["duplicate_reason", "removed", "invalid_reason", "not_found"])(
    "公開停止にしなかったとき(%s)は、画像を置き換えない",
    async (status) => {
      const { deps: d, replaceHiddenPhotos } = deps({ db: result(status) });

      await hidePage(d, ACCESS_TOKEN, PRODUCER_ID, "理由");

      expect(replaceHiddenPhotos).not.toHaveBeenCalled();
    },
  );

  it("公開停止を解除したときは、画像を置き換えない", async () => {
    const { deps: d, replaceHiddenPhotos } = deps({
      db: result("unhidden", [NOTIFICATION_ID]),
    });

    await unhidePage(d, ACCESS_TOKEN, PRODUCER_ID, HIDE_RECORD_ID, "理由");

    expect(replaceHiddenPhotos).not.toHaveBeenCalled();
  });
});

describe("hidePage の、公開停止にするときだけの結果", () => {
  it.each(["duplicate_reason", "removed"] as const)(
    "%s は、そのまま返す",
    async (status) => {
      const { deps: d } = deps({ db: result(status) });

      expect(await hidePage(d, ACCESS_TOKEN, PRODUCER_ID, "理由")).toEqual({
        status,
      });
    },
  );

  it.each(["not_hidden", "already_unhidden", "unhidden_one"])(
    "解除するときだけの結果(%s)が返ったときは、投げる",
    async (status) => {
      await expect(
        hidePage(
          deps({ db: result(status) }).deps,
          ACCESS_TOKEN,
          PRODUCER_ID,
          "理由",
        ),
      ).rejects.toThrow("結果が分かりません");
    },
  );
});

describe("unhidePage の、解除するときだけの結果", () => {
  it("not_hidden は、そのまま返す", async () => {
    const { deps: d } = deps({ db: result("not_hidden") });

    expect(
      await unhidePage(d, ACCESS_TOKEN, PRODUCER_ID, HIDE_RECORD_ID, "理由"),
    ).toEqual({
      status: "not_hidden",
    });
  });

  it.each(["hide_added", "duplicate_reason", "removed"])(
    "公開停止にするときだけの結果(%s)が返ったときは、投げる",
    async (status) => {
      await expect(
        unhidePage(
          deps({ db: result(status) }).deps,
          ACCESS_TOKEN,
          PRODUCER_ID,
          HIDE_RECORD_ID,
          "理由",
        ),
      ).rejects.toThrow("結果が分かりません");
    },
  );
});

describe("解除するのは、解除のページが示していた1件だけである(Issue #490、Issue #492。FR-304)", () => {
  it("1件を解除し、ほかの公開停止が残っているとき(unhidden_one)は、通知の id を返す", async () => {
    const { deps: d } = deps({ db: result("unhidden_one", [NOTIFICATION_ID]) });
    expect(
      await unhidePage(d, ACCESS_TOKEN, PRODUCER_ID, HIDE_RECORD_ID, "理由"),
    ).toEqual({ status: "unhidden_one", notificationIds: [NOTIFICATION_ID] });
  });

  it("その公開停止が、すでに解除されているとき(already_unhidden)は、そのまま返す", async () => {
    const { deps: d } = deps({ db: result("already_unhidden") });
    expect(
      await unhidePage(d, ACCESS_TOKEN, PRODUCER_ID, HIDE_RECORD_ID, "理由"),
    ).toEqual({ status: "already_unhidden" });
  });

  it.each(["", "not-a-uuid"])(
    "記録の id がないときと、形が違うとき(%j)は、どの記録でもない id を渡し、データベースの関数に確かめさせる",
    async (hideRecordId) => {
      const { deps: d, rpc } = deps({ db: result("already_unhidden") });
      expect(
        await unhidePage(d, ACCESS_TOKEN, PRODUCER_ID, hideRecordId, "理由"),
      ).toEqual({ status: "already_unhidden" });
      expect(rpc).toHaveBeenCalledWith(
        "producer_admin_unhide_page",
        expect.objectContaining({
          p_hide_record_id: "00000000-0000-0000-0000-000000000000",
        }),
      );
    },
  );
});

describe("listPageOpenHides", () => {
  it("その人のアクセストークンで、解除されていない公開停止を読む関数を呼び、記録の id、理由、日時を、返ってきた順(公開停止にした順)で返す", async () => {
    const {
      deps: d,
      userRpc,
      createUserClient,
    } = deps({
      user: {
        data: [
          {
            id: HIDE_RECORD_ID,
            reason: "利用規約に反する内容があります",
            changed_at: "2026-12-27T00:15:00Z",
            // 修正の報告があり、前に、修正が済んでいないことを伝えている。
            fix_reported_at: "2026-12-29T03:00:00Z",
            unresolved_body: "紹介文の2行目が、まだ前のままです",
            unresolved_sent_at: "2026-12-28T05:00:00Z",
          },
          {
            id: OTHER_HIDE_RECORD_ID,
            reason: "カバー画像に、ほかの人が写っています",
            changed_at: "2026-12-29T00:15:00Z",
            fix_reported_at: null,
            unresolved_body: null,
            unresolved_sent_at: null,
          },
        ],
        error: null,
      },
    });
    expect(await listPageOpenHides(d, ACCESS_TOKEN, PRODUCER_ID)).toEqual([
      {
        recordId: HIDE_RECORD_ID,
        reason: "利用規約に反する内容があります",
        hiddenAt: "2026-12-27T00:15:00Z",
        fixReportedAt: "2026-12-29T03:00:00Z",
        unresolvedNote: {
          body: "紹介文の2行目が、まだ前のままです",
          sentAt: "2026-12-28T05:00:00Z",
        },
      },
      {
        recordId: OTHER_HIDE_RECORD_ID,
        reason: "カバー画像に、ほかの人が写っています",
        hiddenAt: "2026-12-29T00:15:00Z",
        fixReportedAt: null,
        unresolvedNote: null,
      },
    ]);
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(userRpc).toHaveBeenCalledWith(
      "producer_admin_list_open_page_hides",
      {
        p_producer_id: PRODUCER_ID,
      },
    );
  });

  it("公開停止でないとき(行がない)は、空を返す", async () => {
    const { deps: d } = deps({ user: { data: [], error: null } });
    expect(await listPageOpenHides(d, ACCESS_TOKEN, PRODUCER_ID)).toEqual([]);
  });

  it("形の違う id は、データベースを呼ばずに空を返す", async () => {
    const { deps: d, createUserClient } = deps();
    expect(await listPageOpenHides(d, ACCESS_TOKEN, "not-a-uuid")).toEqual([]);
    expect(createUserClient).not.toHaveBeenCalled();
  });

  it("呼び出しの誤りは、投げる", async () => {
    const { deps: d } = deps({
      user: { data: null, error: new Error("接続できない") },
    });
    await expect(
      listPageOpenHides(d, ACCESS_TOKEN, PRODUCER_ID),
    ).rejects.toThrow("接続できない");
  });
});

describe("listPageHideRecords", () => {
  it("その人のアクセストークンで、記録を読む関数を呼び、消えた管理者のメールアドレスは null にする(FR-307)", async () => {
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
            changed_at: "2026-12-23T04:00:00+00:00",
            action: "unhidden",
            reason: "修正を確認した",
            changed_by_email: null,
          },
          {
            id: HIDE_RECORD_ID,
            hidden_record_id: null,
            changed_at: "2026-12-23T03:00:00+00:00",
            action: "hidden",
            reason: "利用規約に反する内容があります",
            changed_by_email: "staff@example.com",
          },
        ],
        error: null,
      },
    });

    expect(await listPageHideRecords(d, ACCESS_TOKEN, PRODUCER_ID)).toEqual([
      {
        // 解除の記録は、解除した「公開停止にした」記録を指す(画面で、その公開停止の下に示すため)。
        recordId: UNHIDE_RECORD_ID,
        hiddenRecordId: HIDE_RECORD_ID,
        changedAt: "2026-12-23T04:00:00+00:00",
        action: "unhidden",
        reason: "修正を確認した",
        changedByEmail: null,
      },
      {
        recordId: HIDE_RECORD_ID,
        hiddenRecordId: null,
        changedAt: "2026-12-23T03:00:00+00:00",
        action: "hidden",
        reason: "利用規約に反する内容があります",
        changedByEmail: "staff@example.com",
      },
    ]);
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(userRpc).toHaveBeenCalledWith("producer_list_page_hide_records", {
      p_producer_id: PRODUCER_ID,
    });
  });

  it("形の違う生産者の id は、データベースを呼ばずに空を返す", async () => {
    const { deps: d, createUserClient } = deps();

    expect(await listPageHideRecords(d, ACCESS_TOKEN, "x")).toEqual([]);
    expect(createUserClient).not.toHaveBeenCalled();
  });

  it("知らない操作の記録と、読み取りの誤りは、投げる", async () => {
    await expect(
      listPageHideRecords(
        deps({
          user: {
            data: [
              {
                changed_at: "2026-12-23T03:00:00+00:00",
                action: "removed",
                reason: "x",
                changed_by_email: null,
              },
            ],
            error: null,
          },
        }).deps,
        ACCESS_TOKEN,
        PRODUCER_ID,
      ),
    ).rejects.toThrow("操作が分かりません");
    const error = new Error("データベースに接続できない");
    await expect(
      listPageHideRecords(
        deps({ user: { data: null, error } }).deps,
        ACCESS_TOKEN,
        PRODUCER_ID,
      ),
    ).rejects.toBe(error);
  });
});

describe("listOwnPageOpenHides", () => {
  const owner = { accessToken: ACCESS_TOKEN, producerId: PRODUCER_ID };

  it("その人のアクセストークンで、自分の記録を古い順に読み、解除されていない公開停止の理由と日時を、すべて返す(FR-302)", async () => {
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
              action: "hidden",
              reason: "解除された理由",
              changed_at: "2026-12-20T01:00:00Z",
              hidden_record_id: null,
              fix_reported_at: "2026-12-20T05:00:00Z",
            },
            {
              id: UNHIDE_RECORD_ID,
              action: "unhidden",
              reason: "修正を確認した",
              changed_at: "2026-12-21T01:00:00Z",
              hidden_record_id: HIDE_RECORD_ID,
              fix_reported_at: null,
            },
            {
              id: OTHER_HIDE_RECORD_ID,
              action: "hidden",
              reason: "1件目の理由",
              changed_at: "2026-12-27T01:00:00Z",
              hidden_record_id: null,
              fix_reported_at: null,
            },
            {
              id: "70000000-0000-4000-8000-000000000004",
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

    // 解除された公開停止と、解除の記録の理由は、返さない。
    expect(await listOwnPageOpenHides(d, owner)).toEqual([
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
        recordId: "70000000-0000-4000-8000-000000000004",
        reason: "2件目の理由",
        hiddenAt: "2026-12-29T01:00:00Z",
        fixReportedAt: "2026-12-30T01:00:00Z",
        unresolvedNote: null,
      },
    ]);
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(from).toHaveBeenCalledWith("producer_page_hide_unresolved_notes");
    expect(query.order).toHaveBeenCalledWith("sent_at", { ascending: true });
    expect(from).toHaveBeenCalledWith("producer_page_hide_records");
    // 行ごとの決まりに任せず、生産者の id でも絞る。
    expect(query.eq).toHaveBeenCalledWith("producer_id", PRODUCER_ID);
    expect(query.order).toHaveBeenCalledWith("changed_at", {
      ascending: true,
    });
  });

  it("記録がないときは空を返し、読み取りの誤りは投げる", async () => {
    expect(
      await listOwnPageOpenHides(
        deps({ user: { data: [], error: null } }).deps,
        owner,
      ),
    ).toEqual([]);
    const error = new Error("データベースに接続できない");
    await expect(
      listOwnPageOpenHides(deps({ user: { data: null, error } }).deps, owner),
    ).rejects.toBe(error);
    // 伝えた記録の読み取りの誤りも、投げる。
    await expect(
      listOwnPageOpenHides(
        deps({
          user: [
            { data: [], error: null },
            { data: null, error },
          ],
        }).deps,
        owner,
      ),
    ).rejects.toBe(error);
  });
});

describe("reportPageHideFix(FR-355)", () => {
  it("その人のアクセストークンで、画面が示していた公開停止の id(形の合うものだけ)を渡して、報告の関数を呼ぶ", async () => {
    const {
      deps: d,
      userRpc,
      createUserClient,
    } = deps({ user: { data: "reported", error: null } });
    expect(
      await reportPageHideFix(d, ACCESS_TOKEN, [
        HIDE_RECORD_ID,
        "not-a-uuid",
        OTHER_HIDE_RECORD_ID,
      ]),
    ).toBe("reported");
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(userRpc).toHaveBeenCalledWith("producer_report_page_hide_fix", {
      p_shown_hide_ids: [HIDE_RECORD_ID, OTHER_HIDE_RECORD_ID],
    });
  });

  it.each(["not_hidden", "not_producer"] as const)(
    "%s を、そのまま返す",
    async (status) => {
      const { deps: d } = deps({ user: { data: status, error: null } });
      expect(await reportPageHideFix(d, ACCESS_TOKEN, [HIDE_RECORD_ID])).toBe(
        status,
      );
    },
  );

  it("知らない結果と、呼び出しの誤りは、投げる", async () => {
    const unknown = deps({ user: { data: "done", error: null } });
    await expect(
      reportPageHideFix(unknown.deps, ACCESS_TOKEN, []),
    ).rejects.toThrow("done");
    const failed = deps({ user: { data: null, error: new Error("呼べない") } });
    await expect(
      reportPageHideFix(failed.deps, ACCESS_TOKEN, []),
    ).rejects.toThrow("呼べない");
  });
});

describe("sendPageHideUnresolved(FR-356)", () => {
  const REPORTED_AT = "2026-12-29T03:00:00.123456+00:00";
  const send = (
    d: PageHideDeps,
    overrides: {
      producerId?: string;
      hideRecordId?: string;
      fixReportedAt?: string;
      body?: string;
    } = {},
  ) =>
    sendPageHideUnresolved(
      d,
      ACCESS_TOKEN,
      overrides.producerId ?? PRODUCER_ID,
      overrides.hideRecordId ?? HIDE_RECORD_ID,
      overrides.fixReportedAt ?? REPORTED_AT,
      overrides.body ?? " 紹介文の2行目が、\r\nまだ前のままです ",
    );

  it("この画面のセッション、生産者、公開停止の記録、画面が示していた報告の日時、形を直した内容で、シークレットキーの関数を呼び、通知の id を返す", async () => {
    const { deps: d, rpc } = deps({ db: result("sent", [NOTIFICATION_ID]) });
    expect(await send(d)).toEqual({
      status: "sent",
      notificationIds: [NOTIFICATION_ID],
    });
    expect(rpc).toHaveBeenCalledWith(
      "producer_admin_send_page_hide_unresolved",
      {
        p_session_id: admin.sessionId,
        p_auth_user_id: admin.authUserId,
        p_producer_id: PRODUCER_ID,
        p_hide_record_id: HIDE_RECORD_ID,
        p_fix_reported_at: REPORTED_AT,
        p_body: "紹介文の2行目が、\nまだ前のままです",
      },
    );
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

  it("形の違う生産者の id、空か長すぎる内容、日時として読めない報告の日時は、データベースを呼ばずに返す", async () => {
    const { deps: d, rpc } = deps();
    expect(await send(d, { producerId: "x" })).toEqual({ status: "not_found" });
    expect(await send(d, { body: "  " })).toEqual({ status: "invalid_body" });
    expect(
      await send(d, { body: "あ".repeat(PAGE_HIDE_REASON_MAX_LENGTH + 1) }),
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
      "producer_admin_send_page_hide_unresolved",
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

describe("toMissingPublishFields", () => {
  it("記録の値を、公開の条件の項目に直す。ないとき(null)は空にする", () => {
    expect(
      toMissingPublishFields([
        "display_name",
        "offerings",
        "cover_photo",
        "profile_photo",
        "introduction",
      ]),
    ).toEqual([
      "displayName",
      "offerings",
      "coverPhotoPath",
      "profilePhotoPath",
      "introduction",
    ]);
    expect(toMissingPublishFields([])).toEqual([]);
    expect(toMissingPublishFields(null)).toEqual([]);
  });

  it("知らない値は、投げる", () => {
    expect(() => toMissingPublishFields(["shop_address"])).toThrow(
      "足りない項目が分かりません",
    );
  });
});
