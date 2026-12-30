import { describe, expect, it, vi } from "vitest";

import type { SignedInAccount } from "@/modules/account";

import {
  answerProductReport,
  checkProductReport,
  closeProductReport,
  countReportedProducts,
  formatAnswerDue,
  getOwnProductReport,
  getProductReportRecipient,
  listOwnUnansweredReports,
  listProductReports,
  listReportedProducts,
  normalizeProductReportText,
  PRODUCT_REPORT_TEXT_MAX_LENGTH,
  type ProductReportDeps,
  sendProductReport,
} from "./product-report";

// 商品の報告(Issue #465)の分岐を確かめる。データベースを置き換え、データベースの関数が返した結果を、画面に返す結果へ
// 分ける処理を、1つずつ確かめる。データベースの関数が、実際にその結果を返すこと(だれが報告でき、答えられ、読めるか、
// 続けての送信を止めること、期限の数え方)は、pgTAP のテスト(supabase/tests/database/product_reports.test.sql)で確かめている。

const PRODUCT_ID = "50000000-0000-4000-8000-000000000001";
const REPORT_ID = "70000000-0000-4000-8000-000000000001";
const PRODUCER_ID = "30000000-0000-4000-8000-000000000001";
const NOTIFICATION_ID = "60000000-0000-4000-8000-000000000001";
const ACCESS_TOKEN = "access-token";
const owner = { accessToken: ACCESS_TOKEN, producerId: PRODUCER_ID };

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
    user?: Result;
    today?: string;
  } = {},
) {
  const run = (result: Result | undefined) => async () => {
    if (!result) {
      throw new Error("置き換えていない問い合わせが呼ばれた");
    }
    return result;
  };
  const createQuery = (result: Result | undefined) => {
    // 問い合わせは、最後に await したときに結果を返す(then)。条件を足す関数は、同じものを返す。
    const query = {
      select: vi.fn(() => query),
      eq: vi.fn(() => query),
      is: vi.fn(() => query),
      order: vi.fn(() => query),
      maybeSingle: vi.fn(run(result)),
      then: (
        resolve: (value: unknown) => unknown,
        reject: (error: unknown) => unknown,
      ) => run(result)().then(resolve, reject),
    };
    return query;
  };
  const rpc = vi.fn(run(options.db));
  const dbQuery = createQuery(options.db);
  const userRpc = vi.fn(run(options.user));
  const userQuery = createQuery(options.user);
  const from = vi.fn(() => userQuery);
  const createUserClient = vi.fn(() => ({ rpc: userRpc, from }));
  const d = {
    db: { rpc, from: vi.fn(() => dbQuery) },
    createUserClient,
    getSignedInAccount: vi.fn(async () =>
      options.account === undefined ? admin : options.account,
    ),
    todayInJapan: () => options.today ?? "2026-12-30",
  } as unknown as ProductReportDeps & { todayInJapan: () => string };
  return { deps: d, rpc, dbQuery, userRpc, userQuery, from, createUserClient };
}

const ok = (data: unknown): Result => ({ data, error: null });
const failed = (error: Error): Result => ({ data: null, error });

describe("normalizeProductReportText", () => {
  it("前後の空白を除き、送るときに CRLF になった改行を LF にそろえる", () => {
    expect(normalizeProductReportText("  1行目\r\n2行目\n ")).toBe(
      "1行目\n2行目",
    );
  });

  it("空と空白だけの文は受け付けず、上限ちょうどは受け付け、超えると断る", () => {
    const max = PRODUCT_REPORT_TEXT_MAX_LENGTH;
    expect(max).toBe(500);
    expect(normalizeProductReportText("")).toBeNull();
    expect(normalizeProductReportText(" \r\n ")).toBeNull();
    expect(normalizeProductReportText("𠮷".repeat(max))).not.toBeNull();
    expect(normalizeProductReportText("あ".repeat(max + 1))).toBeNull();
  });
});

describe("formatAnswerDue", () => {
  it("期限の日の23時59分として示し、頼まれたときは、年も入れる", () => {
    expect(formatAnswerDue("2027-01-02")).toBe("1月2日 23:59");
    expect(formatAnswerDue("2027-01-02", { withYear: true })).toBe(
      "2027年1月2日 23:59",
    );
  });
});

describe("checkProductReport", () => {
  it("その人のセッションで、商品の id を渡して確かめる", async () => {
    const {
      deps: d,
      userRpc,
      createUserClient,
    } = deps({
      user: ok("can_report"),
    });
    expect(await checkProductReport(d, ACCESS_TOKEN, PRODUCT_ID)).toBe(
      "can_report",
    );
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(userRpc).toHaveBeenCalledWith("product_report_check", {
      p_product_id: PRODUCT_ID,
    });
  });

  it.each([
    ["not_found", "not_found"],
    ["own_product", "own_product"],
    ["already_reported", "already_reported"],
    ["too_many", "too_many"],
    ["not_member", "not_signed_in"],
  ])("データベースが %s を返したら、%s を返す", async (returned, result) => {
    const { deps: d } = deps({ user: ok(returned) });
    expect(await checkProductReport(d, ACCESS_TOKEN, PRODUCT_ID)).toBe(result);
  });

  it("商品の id の形が違うときは、データベースを呼ばない。知らない結果と、データベースの誤りは、投げる", async () => {
    const bad = deps();
    expect(await checkProductReport(bad.deps, ACCESS_TOKEN, "x")).toBe(
      "not_found",
    );
    expect(bad.userRpc).not.toHaveBeenCalled();
    await expect(
      checkProductReport(
        deps({ user: ok("unknown") }).deps,
        ACCESS_TOKEN,
        PRODUCT_ID,
      ),
    ).rejects.toThrow("unknown");
    const error = new Error("接続できない");
    await expect(
      checkProductReport(
        deps({ user: failed(error) }).deps,
        ACCESS_TOKEN,
        PRODUCT_ID,
      ),
    ).rejects.toBe(error);
  });
});

describe("sendProductReport", () => {
  const input = { kind: "safety", body: "  1行目\r\n2行目 " };

  it("その人のセッションで、内容の形を直してから報告し、通知の id を返す", async () => {
    const {
      deps: d,
      userRpc,
      createUserClient,
    } = deps({
      user: ok({ status: "reported", notification_ids: [NOTIFICATION_ID] }),
    });
    expect(await sendProductReport(d, ACCESS_TOKEN, PRODUCT_ID, input)).toEqual(
      { status: "reported", notificationIds: [NOTIFICATION_ID] },
    );
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(userRpc).toHaveBeenCalledWith("product_report_send", {
      p_product_id: PRODUCT_ID,
      p_kind: "safety",
      p_body: "1行目\n2行目",
    });
  });

  it.each([
    [{ kind: "", body: "内容" }],
    [{ kind: "price", body: "内容" }],
    [{ kind: "display", body: " " }],
    [{ kind: "display", body: "あ".repeat(501) }],
  ])(
    "種類か内容の形が違うとき(%#)は、データベースを呼ばずに断る",
    async (bad) => {
      const { deps: d, userRpc } = deps();
      expect(await sendProductReport(d, ACCESS_TOKEN, PRODUCT_ID, bad)).toEqual(
        { status: "invalid" },
      );
      expect(userRpc).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["invalid", "invalid"],
    ["not_found", "not_found"],
    ["own_product", "own_product"],
    ["already_reported", "already_reported"],
    ["too_many", "too_many"],
    ["not_member", "not_signed_in"],
  ])("データベースが %s を返したら、%s を返す", async (returned, status) => {
    const { deps: d } = deps({
      user: ok({ status: returned, notification_ids: [] }),
    });
    expect(await sendProductReport(d, ACCESS_TOKEN, PRODUCT_ID, input)).toEqual(
      { status },
    );
  });

  it("商品の id の形が違うときは、データベースを呼ばない。知らない結果と、データベースの誤りは、投げる", async () => {
    const bad = deps();
    expect(await sendProductReport(bad.deps, ACCESS_TOKEN, "x", input)).toEqual(
      { status: "not_found" },
    );
    expect(bad.userRpc).not.toHaveBeenCalled();
    await expect(
      sendProductReport(
        deps({ user: ok({ status: "unknown" }) }).deps,
        ACCESS_TOKEN,
        PRODUCT_ID,
        input,
      ),
    ).rejects.toThrow("unknown");
    const error = new Error("接続できない");
    await expect(
      sendProductReport(
        deps({ user: failed(error) }).deps,
        ACCESS_TOKEN,
        PRODUCT_ID,
        input,
      ),
    ).rejects.toBe(error);
  });
});

describe("listOwnUnansweredReports", () => {
  it("自分の商品への、答えていない報告を、期限の早い順に読み、期限を過ぎたかを付けて返す", async () => {
    const {
      deps: d,
      from,
      userQuery,
    } = deps({
      today: "2026-12-30",
      user: ok([
        {
          id: "a",
          kind: "display",
          answer_due_on: "2026-12-29",
          products: { name: "はちみつ" },
        },
        {
          id: "b",
          kind: "other",
          answer_due_on: "2026-12-30",
          products: null,
        },
      ]),
    });
    expect(await listOwnUnansweredReports(d, owner)).toEqual([
      {
        reportId: "a",
        name: "はちみつ",
        kind: "display",
        answerDueOn: "2026-12-29",
        overdue: true,
      },
      // 期限の日の間は、まだ過ぎていない。
      {
        reportId: "b",
        name: null,
        kind: "other",
        answerDueOn: "2026-12-30",
        overdue: false,
      },
    ]);
    expect(from).toHaveBeenCalledWith("product_reports");
    expect(userQuery.eq).toHaveBeenCalledWith("producer_id", PRODUCER_ID);
    expect(userQuery.is).toHaveBeenCalledWith("answered_at", null);
    expect(userQuery.order).toHaveBeenNthCalledWith(1, "answer_due_on", {
      ascending: true,
    });
  });

  it("データベースの誤りは、そのまま投げる", async () => {
    const error = new Error("接続できない");
    await expect(
      listOwnUnansweredReports(deps({ user: failed(error) }).deps, owner),
    ).rejects.toBe(error);
  });
});

describe("getOwnProductReport", () => {
  const row = {
    id: REPORT_ID,
    product_id: PRODUCT_ID,
    kind: "safety",
    body: "内容",
    reported_at: "2026-12-27T00:00:00Z",
    answer_due_on: "2026-12-30",
    answer: null,
    answer_reason: null,
    answered_at: null,
    products: { name: "とうもろこし" },
  };

  it("自分の商品への報告を1件読む。答えていないときは、答えが null になる", async () => {
    const { deps: d, userQuery } = deps({ user: ok(row) });
    expect(await getOwnProductReport(d, owner, REPORT_ID)).toEqual({
      reportId: REPORT_ID,
      productId: PRODUCT_ID,
      name: "とうもろこし",
      kind: "safety",
      body: "内容",
      reportedAt: "2026-12-27T00:00:00Z",
      answerDueOn: "2026-12-30",
      overdue: false,
      answer: null,
    });
    expect(userQuery.eq).toHaveBeenCalledWith("id", REPORT_ID);
    expect(userQuery.eq).toHaveBeenCalledWith("producer_id", PRODUCER_ID);
    // だれが報告したかの列は、生産者には読む権限がない。読もうとすると、画面が開けなくなる。
    expect(userQuery.select).toHaveBeenCalledWith(
      expect.not.stringContaining("reporter"),
    );
  });

  it("答えた報告では、答え、理由、日時を返す", async () => {
    const { deps: d } = deps({
      user: ok({
        ...row,
        answer: "no_problem",
        answer_reason: "理由",
        answered_at: "2026-12-28T00:00:00Z",
      }),
    });
    expect((await getOwnProductReport(d, owner, REPORT_ID))?.answer).toEqual({
      answer: "no_problem",
      reason: "理由",
      answeredAt: "2026-12-28T00:00:00Z",
    });
  });

  it("読めない報告と、形の違う id には、null を返す。データベースの誤りは投げる", async () => {
    expect(
      await getOwnProductReport(
        deps({ user: ok(null) }).deps,
        owner,
        REPORT_ID,
      ),
    ).toBeNull();
    const bad = deps();
    expect(await getOwnProductReport(bad.deps, owner, "x")).toBeNull();
    expect(bad.from).not.toHaveBeenCalled();
    const error = new Error("接続できない");
    await expect(
      getOwnProductReport(deps({ user: failed(error) }).deps, owner, REPORT_ID),
    ).rejects.toBe(error);
  });
});

describe("answerProductReport", () => {
  it("「対応しました」では、欄に残っていた理由を渡さない", async () => {
    const { deps: d, userRpc } = deps({ user: ok("answered") });
    expect(
      await answerProductReport(d, ACCESS_TOKEN, REPORT_ID, {
        answer: "handled",
        reason: "選び直す前に入れた文",
      }),
    ).toBe("answered");
    expect(userRpc).toHaveBeenCalledWith("product_report_answer", {
      p_report_id: REPORT_ID,
      p_answer: "handled",
    });
  });

  it("「問題ありません」では、理由の形を直して渡す", async () => {
    const { deps: d, userRpc } = deps({ user: ok("answered") });
    await answerProductReport(d, ACCESS_TOKEN, REPORT_ID, {
      answer: "no_problem",
      reason: " 理由\r\n2行目 ",
    });
    expect(userRpc).toHaveBeenCalledWith("product_report_answer", {
      p_report_id: REPORT_ID,
      p_answer: "no_problem",
      p_reason: "理由\n2行目",
    });
  });

  it.each([
    [{ answer: "", reason: "" }, "invalid_answer"],
    [{ answer: "later", reason: "" }, "invalid_answer"],
    [{ answer: "no_problem", reason: " " }, "invalid_reason"],
    [{ answer: "no_problem", reason: "あ".repeat(501) }, "invalid_reason"],
  ])(
    "答えか理由の形が違うとき(%#)は、データベースを呼ばずに断る",
    async (input, result) => {
      const { deps: d, userRpc } = deps();
      expect(await answerProductReport(d, ACCESS_TOKEN, REPORT_ID, input)).toBe(
        result,
      );
      expect(userRpc).not.toHaveBeenCalled();
    },
  );

  it.each([["already_answered"], ["not_found"], ["not_producer"]])(
    "データベースが %s を返したら、そのまま返す",
    async (returned) => {
      const { deps: d } = deps({ user: ok(returned) });
      expect(
        await answerProductReport(d, ACCESS_TOKEN, REPORT_ID, {
          answer: "handled",
          reason: "",
        }),
      ).toBe(returned);
    },
  );

  it("報告の id の形が違うときは、データベースを呼ばない。知らない結果と、データベースの誤りは、投げる", async () => {
    const input = { answer: "handled", reason: "" };
    const bad = deps();
    expect(await answerProductReport(bad.deps, ACCESS_TOKEN, "x", input)).toBe(
      "not_found",
    );
    expect(bad.userRpc).not.toHaveBeenCalled();
    await expect(
      answerProductReport(
        deps({ user: ok("unknown") }).deps,
        ACCESS_TOKEN,
        REPORT_ID,
        input,
      ),
    ).rejects.toThrow("unknown");
    const error = new Error("接続できない");
    await expect(
      answerProductReport(
        deps({ user: failed(error) }).deps,
        ACCESS_TOKEN,
        REPORT_ID,
        input,
      ),
    ).rejects.toBe(error);
  });
});

describe("closeProductReport", () => {
  it("この画面のセッション、商品の id、報告の id を渡して、対応済みにする関数を呼ぶ", async () => {
    const { deps: d, rpc } = deps({ db: ok("closed") });
    expect(
      await closeProductReport(d, ACCESS_TOKEN, PRODUCT_ID, REPORT_ID),
    ).toEqual({ status: "closed" });
    expect(rpc).toHaveBeenCalledWith("product_admin_close_report", {
      p_session_id: admin.sessionId,
      p_auth_user_id: admin.authUserId,
      p_product_id: PRODUCT_ID,
      p_report_id: REPORT_ID,
    });
  });

  it.each([[null], [{ ...admin, accountKind: "member" as const }]])(
    "ログインを終えた管理者でないとき(%#)は、データベースを呼ばずに断る",
    async (account) => {
      const { deps: d, rpc } = deps({ account });
      expect(
        await closeProductReport(d, ACCESS_TOKEN, PRODUCT_ID, REPORT_ID),
      ).toEqual({ status: "not_signed_in" });
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["x", REPORT_ID],
    [PRODUCT_ID, "x"],
  ])(
    "id の形が違うとき(%#)は、データベースを呼ばずに、見つからないと返す",
    async (productId, reportId) => {
      const { deps: d, rpc } = deps();
      expect(
        await closeProductReport(d, ACCESS_TOKEN, productId, reportId),
      ).toEqual({ status: "not_found" });
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["already_closed", "already_closed"],
    ["not_needed", "not_needed"],
    ["not_found", "not_found"],
    ["rejected", "not_signed_in"],
  ])("データベースが %s を返したら、%s を返す", async (returned, status) => {
    const { deps: d } = deps({ db: ok(returned) });
    expect(
      await closeProductReport(d, ACCESS_TOKEN, PRODUCT_ID, REPORT_ID),
    ).toEqual({ status });
  });

  it("知らない結果と、データベースの誤りは、投げる", async () => {
    await expect(
      closeProductReport(
        deps({ db: ok("unknown") }).deps,
        ACCESS_TOKEN,
        PRODUCT_ID,
        REPORT_ID,
      ),
    ).rejects.toThrow("unknown");
    const error = new Error("接続できない");
    await expect(
      closeProductReport(
        deps({ db: failed(error) }).deps,
        ACCESS_TOKEN,
        PRODUCT_ID,
        REPORT_ID,
      ),
    ).rejects.toBe(error);
  });
});

describe("管理者が読む一覧と件数", () => {
  it("対応が要る商品を、全体の件数とともに返す", async () => {
    const { deps: d, userRpc } = deps({
      user: ok([
        {
          id: PRODUCT_ID,
          producer_id: PRODUCER_ID,
          producer_name: null,
          producer_removed: false,
          name: "とうもろこし",
          photo_path: null,
          status: "archived",
          sales_stopped: true,
          stock: 3,
          hidden_at: null,
          edited_at: null,
          total_count: 7,
        },
      ]),
    });
    expect(await listReportedProducts(d, ACCESS_TOKEN)).toEqual({
      products: [
        {
          productId: PRODUCT_ID,
          producerId: PRODUCER_ID,
          producerName: null,
          producerRemoved: false,
          name: "とうもろこし",
          photoPath: null,
          status: "archived",
          salesStopped: true,
          stock: 3,
          hiddenAt: null,
          editedAt: null,
        },
      ],
      total: 7,
    });
    expect(userRpc).toHaveBeenCalledWith(
      "product_admin_list_reported",
      expect.objectContaining({ p_offset: 0 }),
    );
    expect(
      await listReportedProducts(deps({ user: ok([]) }).deps, ACCESS_TOKEN),
    ).toEqual({ products: [], total: 0 });
  });

  it("報告の、空のことがある値を null にし、答えと、対応済みの記録をまとめて返す", async () => {
    const row = {
      id: REPORT_ID,
      product_id: PRODUCT_ID,
      kind: "display",
      body: "内容",
      reported_at: "2026-12-20T00:00:00Z",
      reporter_email: null,
      answer_due_on: "2026-12-23",
      answer: null,
      answer_reason: null,
      answered_at: null,
      overdue: true,
      needs_admin: true,
      closed_at: null,
      closed_by_email: null,
    };
    const { deps: d, userRpc } = deps({
      user: ok([
        row,
        {
          ...row,
          reporter_email: "member@example.com",
          answer: "handled",
          answered_at: "2026-12-21T00:00:00Z",
          overdue: false,
          needs_admin: false,
          closed_at: "2026-12-22T00:00:00Z",
        },
      ]),
    });
    const reports = await listProductReports(
      d,
      ACCESS_TOKEN,
      [PRODUCT_ID, "x"],
      { onlyNeeded: true },
    );
    expect(userRpc).toHaveBeenCalledWith("product_admin_list_reports", {
      p_product_ids: [PRODUCT_ID],
      p_only_needed: true,
    });
    expect(reports[0]).toEqual({
      reportId: REPORT_ID,
      productId: PRODUCT_ID,
      kind: "display",
      body: "内容",
      reportedAt: "2026-12-20T00:00:00Z",
      reporterEmail: null,
      answerDueOn: "2026-12-23",
      overdue: true,
      answer: null,
      needsAdmin: true,
      closed: null,
    });
    expect(reports[1]).toMatchObject({
      reporterEmail: "member@example.com",
      answer: {
        answer: "handled",
        reason: null,
        answeredAt: "2026-12-21T00:00:00Z",
      },
      needsAdmin: false,
      closed: { closedAt: "2026-12-22T00:00:00Z", closedByEmail: null },
    });
  });

  it("商品がないときは、データベースを呼ばない", async () => {
    const { deps: d, userRpc } = deps();
    expect(
      await listProductReports(d, ACCESS_TOKEN, [], { onlyNeeded: true }),
    ).toEqual([]);
    expect(userRpc).not.toHaveBeenCalled();
  });

  it("対応が要る商品の数を返す。データベースの誤りは、どの読み取りでも投げる", async () => {
    expect(
      await countReportedProducts(deps({ user: ok(2) }).deps, ACCESS_TOKEN),
    ).toBe(2);
    const error = new Error("接続できない");
    const { deps: d } = deps({ user: failed(error) });
    await expect(countReportedProducts(d, ACCESS_TOKEN)).rejects.toBe(error);
    await expect(listReportedProducts(d, ACCESS_TOKEN)).rejects.toBe(error);
    await expect(
      listProductReports(d, ACCESS_TOKEN, [PRODUCT_ID], { onlyNeeded: false }),
    ).rejects.toBe(error);
  });
});

describe("getProductReportRecipient", () => {
  const record = {
    id: REPORT_ID,
    producer_id: PRODUCER_ID,
    product_name: "報告したときの名前",
    kind: "safety",
    body: "内容",
    answer_due_on: "2027-01-02",
  };
  const read = (db: Result, to: string | null = "p@example.com") => {
    const { deps: d, dbQuery } = deps({ db });
    const getProducerRecipient = vi.fn(async () => (to ? { to } : null));
    return {
      dbQuery,
      getProducerRecipient,
      result: getProductReportRecipient(
        { db: d.db, getProducerRecipient },
        NOTIFICATION_ID,
      ),
    };
  };

  it("通知の id で記録を読み、生産者の宛先と、記録に残した中身を返す。だれが報告したかは読まない", async () => {
    const { result, dbQuery, getProducerRecipient } = read(ok(record));
    expect(await result).toEqual({
      to: "p@example.com",
      reportId: REPORT_ID,
      productName: "報告したときの名前",
      kindLabel: "安全に関わること",
      body: "内容",
      answerDue: "1月2日 23:59",
    });
    expect(dbQuery.eq).toHaveBeenCalledWith("notification_id", NOTIFICATION_ID);
    expect(dbQuery.select).toHaveBeenCalledWith(
      expect.not.stringContaining("reporter"),
    );
    expect(getProducerRecipient).toHaveBeenCalledWith(PRODUCER_ID);
  });

  it("記録がないときと、宛先が読めないときは、null を返す。データベースの誤りは投げる", async () => {
    expect(await read(ok(null)).result).toBeNull();
    expect(await read(ok(record), null).result).toBeNull();
    const error = new Error("接続できない");
    await expect(read(failed(error)).result).rejects.toBe(error);
  });
});
