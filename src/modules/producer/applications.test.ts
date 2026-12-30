import { describe, expect, it, vi } from "vitest";

import type { SignedInAccount } from "../account";

import {
  countOpenShopApplications,
  declineShopApplication,
  deleteExpiredShopApplications,
  type InviteApplicantDeps,
  inviteShopApplicant,
  listHandledShopApplications,
  listOpenShopApplications,
  submitShopApplication,
} from "./applications";

// 出店の申し込み(Issue #434)の分岐を確かめる。データベースを置き換え、渡す引数と、データベースの関数が返した結果を分ける処理を確かめる。
// データベースの関数が、実際にその結果を返すことは、pgTAP のテスト(supabase/tests/database/producer_applications.test.sql)で、
// ローカルの Supabase で申し込みから招待のメールまでがつながることは、applications.serial.test.ts で確かめる。

const APPLICATION_ID = "60000000-0000-4000-8000-000000000001";
const ACCESS_TOKEN = "access-token";

const admin: SignedInAccount = {
  sessionId: "10000000-0000-4000-8000-0000000000a1",
  authUserId: "00000000-0000-4000-8000-0000000000a1",
  email: "owner@example.com",
  emailKey: "\\x00",
  accountKind: "admin",
};

function fakeDb(data: unknown, error: unknown = null) {
  const rpc = vi.fn(async () => ({ data, error }));
  return { rpc } as unknown as InviteApplicantDeps["db"] & { rpc: typeof rpc };
}

const input = {
  applicantName: "見本 花子",
  shopName: "農作物の販売",
  email: "hanako@example.com",
  items: "とうもろこし",
};

describe("submitShopApplication", () => {
  it("前後の空白を除き、メールアドレスを小文字に、改行を LF にそろえて、保存の関数に渡す", async () => {
    const db = fakeDb("accepted");

    expect(
      await submitShopApplication(
        { db },
        {
          applicantName: " 見本\r\n花子 ",
          shopName: " 農作物の\r\n販売\n",
          email: " Hanako@Example.com ",
          items: "\r\nとうもろこし\r\n季節の野菜\r\n",
        },
      ),
    ).toEqual({ status: "accepted" });
    expect(db.rpc).toHaveBeenCalledTimes(1);
    expect(db.rpc).toHaveBeenCalledWith("producer_submit_application", {
      p_applicant_name: "見本 花子",
      p_shop_name: "農作物の 販売",
      p_email: "hanako@example.com",
      p_items: "とうもろこし\n季節の野菜",
    });
  });

  it.each([
    ["名前が空", { applicantName: "" }],
    ["名前が空白だけ", { applicantName: " \u3000" }],
    ["名前が51文字", { applicantName: "あ".repeat(51) }],
    ["店の名前が空", { shopName: "" }],
    ["店の名前が51文字", { shopName: "あ".repeat(51) }],
    ["メールアドレスが空", { email: "" }],
    ["メールアドレスの形が違う", { email: "hanako@example" }],
    ["商品やサービスが空", { items: "\r\n" }],
    ["商品やサービスが501文字", { items: "あ".repeat(501) }],
  ])("%sのときは、保存の関数を呼ばずに断る", async (_, change) => {
    const db = fakeDb("accepted");
    expect(
      await submitShopApplication({ db }, { ...input, ...change }),
    ).toEqual({ status: "invalid" });
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it("上限の長さまでを受け付ける。サロゲートペアの文字と改行は、1文字と数える", async () => {
    const db = fakeDb("accepted");
    expect(
      await submitShopApplication(
        { db },
        {
          ...input,
          applicantName: "𠮷".repeat(50),
          shopName: "あ".repeat(50),
          items: `あ\r\n${"𠮷".repeat(498)}`,
        },
      ),
    ).toEqual({ status: "accepted" });
  });

  it("24時間に受け付ける件数に達しているときと、データベースが形で断ったときは、その結果を返す", async () => {
    for (const status of ["closed", "invalid"]) {
      expect(
        await submitShopApplication({ db: fakeDb(status) }, input),
      ).toEqual({ status });
    }
  });

  it("データベースの誤りと、分からない結果は、投げる", async () => {
    const error = new Error("データベースにつなげません");
    await expect(
      submitShopApplication({ db: fakeDb(null, error) }, input),
    ).rejects.toBe(error);
    await expect(
      submitShopApplication({ db: fakeDb("unknown") }, input),
    ).rejects.toThrow("出店を申し込んだ結果が分かりません");
  });
});

const openRow = {
  application_id: APPLICATION_ID,
  applicant_name: "見本 花子",
  shop_name: "農作物の販売",
  email: "hanako@example.com",
  items: "とうもろこし",
  applied_at: "2026-12-31T00:00:00+00:00",
};
const open = {
  applicationId: APPLICATION_ID,
  applicantName: "見本 花子",
  shopName: "農作物の販売",
  email: "hanako@example.com",
  items: "とうもろこし",
  appliedAt: "2026-12-31T00:00:00+00:00",
};

describe("管理者が読む一覧と件数", () => {
  it("その人のログインの状態で、まだ対応していない申し込みを読む", async () => {
    const db = fakeDb([openRow]);
    const createUserClient = vi.fn(() => db);
    expect(
      await listOpenShopApplications({ createUserClient }, ACCESS_TOKEN),
    ).toEqual([open]);
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(db.rpc).toHaveBeenCalledWith("producer_list_open_applications");
  });

  it("その人のログインの状態で、対応した申し込みを、結果と日時と一緒に読む", async () => {
    const handled = { handled_at: "2026-12-31T01:00:00+00:00" };
    const db = fakeDb([
      { ...openRow, ...handled, result: "invited" },
      { ...openRow, ...handled, result: "declined" },
    ]);
    const createUserClient = vi.fn(() => db);
    expect(
      await listHandledShopApplications({ createUserClient }, ACCESS_TOKEN),
    ).toEqual([
      { ...open, result: "invited", handledAt: handled.handled_at },
      { ...open, result: "declined", handledAt: handled.handled_at },
    ]);
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(db.rpc).toHaveBeenCalledWith("producer_list_handled_applications");
  });

  it("対応した結果が分からないときは、投げる", async () => {
    await expect(
      listHandledShopApplications(
        {
          createUserClient: () => fakeDb([{ ...openRow, result: "unknown" }]),
        },
        ACCESS_TOKEN,
      ),
    ).rejects.toThrow("申し込みに対応した結果が分かりません");
  });

  it("その人のログインの状態で、まだ対応していない申し込みの数を読む(FR-136)", async () => {
    const db = fakeDb(3);
    const createUserClient = vi.fn(() => db);
    expect(
      await countOpenShopApplications({ createUserClient }, ACCESS_TOKEN),
    ).toBe(3);
    expect(createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(db.rpc).toHaveBeenCalledWith("producer_count_open_applications");
  });

  it("データベースの誤りは、そのまま投げる", async () => {
    const error = new Error("データベースにつなげません");
    const deps = { createUserClient: () => fakeDb(null, error) };
    for (const read of [
      listOpenShopApplications,
      listHandledShopApplications,
      countOpenShopApplications,
    ]) {
      await expect(read(deps, ACCESS_TOKEN)).rejects.toBe(error);
    }
  });
});

function handleDeps(
  db: InviteApplicantDeps["db"],
  account: SignedInAccount | null = admin,
): InviteApplicantDeps {
  return {
    db,
    getSignedInAccount: vi.fn(async () => account),
    issueExpiringLink: () => ({
      linkId: "link-1",
      tokenHash: "\\x01",
      expiresAt: "2026-12-31T02:00:00.000Z",
    }),
    newId: () => "notification-1",
  };
}

describe("inviteShopApplicant", () => {
  it("この画面のログインの状態、申し込みの id、新しいリンクと通知の id を渡し、送る通知の id を返す(FR-001)", async () => {
    const db = fakeDb("sent");
    expect(
      await inviteShopApplicant(handleDeps(db), ACCESS_TOKEN, APPLICATION_ID),
    ).toEqual({ status: "sent", notificationId: "notification-1" });
    expect(db.rpc).toHaveBeenCalledTimes(1);
    expect(db.rpc).toHaveBeenCalledWith("producer_invite_applicant", {
      p_session_id: admin.sessionId,
      p_auth_user_id: admin.authUserId,
      p_application_id: APPLICATION_ID,
      p_link_id: "link-1",
      p_token_hash: "\\x01",
      p_expires_at: "2026-12-31T02:00:00.000Z",
      p_notification_id: "notification-1",
    });
  });

  it.each([
    ["admin_email", "admin_email"],
    ["already_producer", "already_producer"],
    ["already_handled", "already_handled"],
    ["not_found", "not_found"],
    ["rejected", "not_signed_in"],
  ])(
    "データベースの関数が %s を返したときは、%s を返す",
    async (data, status) => {
      expect(
        await inviteShopApplicant(
          handleDeps(fakeDb(data)),
          ACCESS_TOKEN,
          APPLICATION_ID,
        ),
      ).toEqual({ status });
    },
  );
});

describe("declineShopApplication", () => {
  it("この画面のログインの状態と、申し込みの id を渡す", async () => {
    const db = fakeDb("declined");
    expect(
      await declineShopApplication(
        handleDeps(db),
        ACCESS_TOKEN,
        APPLICATION_ID,
      ),
    ).toEqual({ status: "declined" });
    expect(db.rpc).toHaveBeenCalledWith("producer_decline_application", {
      p_session_id: admin.sessionId,
      p_auth_user_id: admin.authUserId,
      p_application_id: APPLICATION_ID,
    });
  });

  it.each([
    ["already_handled", "already_handled"],
    ["not_found", "not_found"],
    ["rejected", "not_signed_in"],
  ])(
    "データベースの関数が %s を返したときは、%s を返す",
    async (data, status) => {
      expect(
        await declineShopApplication(
          handleDeps(fakeDb(data)),
          ACCESS_TOKEN,
          APPLICATION_ID,
        ),
      ).toEqual({ status });
    },
  );
});

describe.each([
  ["招待を送る", inviteShopApplicant],
  ["招待しない", declineShopApplication],
])("%s操作の、共通の決まり", (_, handle) => {
  it("ログインしていない画面と、会員の画面からは、データベースを呼ばずに断る", async () => {
    for (const account of [
      null,
      { ...admin, accountKind: "member" as const },
    ]) {
      const db = fakeDb("sent");
      expect(
        await handle(handleDeps(db, account), ACCESS_TOKEN, APPLICATION_ID),
      ).toEqual({ status: "not_signed_in" });
      expect(db.rpc).not.toHaveBeenCalled();
    }
  });

  it("形の違う申し込みの id は、データベースに渡さずに not_found を返す", async () => {
    for (const id of ["", `${APPLICATION_ID}0`, `0${APPLICATION_ID}`]) {
      const db = fakeDb("sent");
      expect(await handle(handleDeps(db), ACCESS_TOKEN, id)).toEqual({
        status: "not_found",
      });
      expect(db.rpc).not.toHaveBeenCalled();
    }
  });

  it("データベースの誤りと、分からない結果は、投げる", async () => {
    const error = new Error("データベースにつなげません");
    await expect(
      handle(handleDeps(fakeDb(null, error)), ACCESS_TOKEN, APPLICATION_ID),
    ).rejects.toBe(error);
    await expect(
      handle(handleDeps(fakeDb("unknown")), ACCESS_TOKEN, APPLICATION_ID),
    ).rejects.toThrow("結果が分かりません");
  });
});

describe("deleteExpiredShopApplications", () => {
  it("1回に100件までを削除し、削除した数を返す(OPS-031)", async () => {
    const db = fakeDb(2);
    expect(await deleteExpiredShopApplications({ db })).toBe(2);
    expect(db.rpc).toHaveBeenCalledWith(
      "producer_delete_expired_applications",
      {
        p_limit: 100,
      },
    );
  });

  it("データベースの誤りは、そのまま投げる", async () => {
    const error = new Error("データベースにつなげません");
    await expect(
      deleteExpiredShopApplications({ db: fakeDb(null, error) }),
    ).rejects.toBe(error);
  });
});
