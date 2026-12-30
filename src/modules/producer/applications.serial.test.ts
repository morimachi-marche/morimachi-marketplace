import { randomUUID } from "node:crypto";

import { beforeEach, describe, expect, it } from "vitest";

import {
  createStaff,
  testLinkTokenSecret,
  uniqueEmail,
} from "../../../tests/support/account-fixtures";
import {
  createTestNotificationDeps,
  fakeMailSender,
  testSiteUrl,
} from "../../../tests/support/notification";
import {
  createTestAnonClient,
  createTestSupabase,
  insertLoginSession,
  openTestDatabase,
  resetDatabase,
} from "../../../tests/support/supabase";
import type { SignedInAccount } from "../account";
import { issueExpiringLink } from "../account/expiring-link";
import { sendNotification } from "../notification/send";

import {
  deleteExpiredShopApplications,
  type InviteApplicantDeps,
  inviteShopApplicant,
  submitShopApplication,
} from "./applications";
import { PRODUCER_INVITATION_PATH } from "./invitations";

// 出店の申し込み(Issue #434)から、招待のメールが届くまでと、残す期間を過ぎた申し込みの削除を、ローカルの Supabase で確かめる。
// 24時間に受け付ける件数は、サイト全体で数え、削除は、すべての申し込みを扱うため、ほかのテストと同時に動かさない(TST-023)。
// メール送信サービスは置き換え、受け取った中身で確かめる(TST-021)。

const db = createTestSupabase();

beforeEach(resetDatabase);

function application(email: string) {
  return {
    applicantName: "見本 花子",
    shopName: "農作物の販売",
    email,
    items: "とうもろこし\r\n季節の野菜",
  };
}

type Row = {
  id: string;
  shop_name: string;
  items: string;
  result: string | null;
};

// 申し込みの表は、シークレットキーからも読めないため、データベースに直接つないで読む。
async function applicationsOf(email: string): Promise<Row[]> {
  const sql = openTestDatabase();
  try {
    return await sql<Row[]>`
      select id, shop_name, items, result
      from public.producer_applications
      where email = ${email}
      order by applied_at
    `;
  } finally {
    await sql.end();
  }
}

async function signedInStaff(): Promise<SignedInAccount> {
  const staff = await createStaff(db);
  const sessionId = await insertLoginSession(staff.authUserId, {
    createdAt: new Date(),
    secondFactorVerifiedAt: new Date(),
    aal: "aal2",
  });
  return {
    sessionId,
    authUserId: staff.authUserId,
    email: staff.email,
    emailKey: "\\x00",
    accountKind: "admin",
  };
}

function depsFor(account: SignedInAccount): InviteApplicantDeps {
  return {
    db,
    getSignedInAccount: async () => account,
    issueExpiringLink: () =>
      issueExpiringLink({
        linkTokenSecret: testLinkTokenSecret,
        now: () => new Date(),
        newId: randomUUID,
      }),
    newId: randomUUID,
  };
}

describe("ローカルの Supabase での、出店の申し込み", () => {
  it("申し込んだ人に招待を送ると、申し込みのメールアドレスに、招待のメールが届く(FR-001、IF-090)", async () => {
    const admin = await signedInStaff();
    const email = uniqueEmail();
    expect(await submitShopApplication({ db }, application(email))).toEqual({
      status: "accepted",
    });
    // 同じメールアドレスの2回目は、同じ結果を返し、保存しない。
    expect(
      await submitShopApplication(
        { db },
        { ...application(email.toUpperCase()), shopName: "2回目" },
      ),
    ).toEqual({ status: "accepted" });
    const [saved, ...others] = await applicationsOf(email);
    expect(others).toEqual([]);
    expect(saved).toMatchObject({
      shop_name: "農作物の販売",
      items: "とうもろこし\n季節の野菜",
      result: null,
    });

    const invited = await inviteShopApplicant(
      depsFor(admin),
      "access-token",
      saved.id,
    );
    if (invited.status !== "sent") {
      throw new Error(`招待を送れなかった: ${invited.status}`);
    }
    const { mailSender, delivered } = fakeMailSender();
    expect(
      await sendNotification(
        createTestNotificationDeps(db, {
          mailSender,
          allowedRecipients: [email],
        }),
        invited.notificationId,
      ),
    ).toBe("sent");
    expect(delivered).toHaveLength(1);
    expect(delivered[0].mail.to).toBe(email);
    expect(delivered[0].mail.text).toContain(
      `${testSiteUrl}${PRODUCER_INVITATION_PATH}?token=`,
    );
    expect((await applicationsOf(email))[0].result).toBe("invited");

    // もう一度は、送れない。
    expect(
      await inviteShopApplicant(depsFor(admin), "access-token", saved.id),
    ).toEqual({ status: "already_handled" });
  });

  it("管理者のアカウントのメールアドレスの申し込みには、招待を送らず、まだ対応していないまま残す(FR-004)", async () => {
    const admin = await signedInStaff();
    await submitShopApplication({ db }, application(admin.email));
    const [saved] = await applicationsOf(admin.email);
    expect(
      await inviteShopApplicant(depsFor(admin), "access-token", saved.id),
    ).toEqual({ status: "admin_email" });
    expect((await applicationsOf(admin.email))[0].result).toBeNull();
  });

  it("ブラウザから直接、申し込みの関数を呼べず、申し込みの表を読めない(AUTH-039、AUTH-042)", async () => {
    const anon = createTestAnonClient();
    const submitted = await anon.rpc("producer_submit_application", {
      p_applicant_name: "名",
      p_shop_name: "店",
      p_email: "a@example.com",
      p_items: "豆",
    });
    expect(submitted.error?.code).toBe("42501");
    const read = await anon.from("producer_applications").select("id");
    expect(read.error?.code).toBe("42501");
  });

  it("残す期間を過ぎた申し込みだけを、行ごと削除する(NFR-023、OPS-052)", async () => {
    const expired = uniqueEmail();
    const kept = uniqueEmail();
    await submitShopApplication({ db }, application(expired));
    await submitShopApplication({ db }, application(kept));
    const sql = openTestDatabase();
    try {
      await sql`
        update public.producer_applications
        set applied_at = now() - interval '400 days'
        where email = ${expired}
      `;
    } finally {
      await sql.end();
    }

    expect(await deleteExpiredShopApplications({ db })).toBe(1);
    expect(await applicationsOf(expired)).toEqual([]);
    expect(await applicationsOf(kept)).toHaveLength(1);
    expect(await deleteExpiredShopApplications({ db })).toBe(0);
  });
});
