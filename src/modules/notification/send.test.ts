import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createAlreadyRegisteredNotification,
  createApplication,
  createMember,
  createStaff,
  testLinkTokenSecret,
} from "../../../tests/support/account-fixtures";
import {
  addProducerPageHideNotice,
  createProducer,
} from "../../../tests/support/producer-fixtures";
import {
  addProductAdminNote,
  addProductReport,
  addProductHideNotice,
  createProduct,
} from "../../../tests/support/product-fixtures";
import {
  createTestNotificationDeps,
  fakeMailSender,
  findNotification,
  testSiteUrl,
} from "../../../tests/support/notification";
import { createTestSupabase } from "../../../tests/support/supabase";
import { createLinkToken } from "../account/link-token";

import { sendNotification } from "./send";

// 1件の知らせを送る処理を、ローカルの Supabase に接続して確かめる(TST-004)。
// メール送信サービスを置き換え、受け取った中身と、送った知らせの記録で確かめる(TST-021)。
// どのテストも、そのテストが作った記録だけを使う(TST-023)。

const db = createTestSupabase();
const hour = 60 * 60 * 1000;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("sendNotification", () => {
  it("登録の確認のメールを、知らせの id を鍵にして送り、送った日時を入れる", async () => {
    const application = await createApplication(db);
    const { mailSender, delivered } = fakeMailSender();
    const now = new Date();
    const deps = createTestNotificationDeps(db, {
      mailSender,
      allowedRecipients: [application.email],
      now: () => now,
    });

    expect(await sendNotification(deps, application.notificationId)).toBe(
      "sent",
    );

    const token = createLinkToken(testLinkTokenSecret, application.linkId);
    expect(delivered).toHaveLength(1);
    expect(delivered[0].key).toBe(application.notificationId);
    expect(delivered[0].mail.to).toBe(application.email);
    expect(delivered[0].mail.text).toContain(
      `${testSiteUrl}/signup/confirm?token=${token}`,
    );
    const record = await findNotification(db, application.notificationId);
    expect(new Date(record.sent_at ?? 0)).toEqual(now);
    expect(record.skipped_at).toBeNull();
  });

  it("すでに登録されている知らせには、ログインのページへのリンクを入れる", async () => {
    const member = await createMember(db);
    const id = await createAlreadyRegisteredNotification(db, member.memberId);
    const { mailSender, delivered } = fakeMailSender();
    const deps = createTestNotificationDeps(db, {
      mailSender,
      allowedRecipients: [member.email],
    });

    expect(await sendNotification(deps, id)).toBe("sent");

    expect(delivered[0].mail.to).toBe(member.email);
    expect(delivered[0].mail.text).toContain(`${testSiteUrl}/login`);
    expect(delivered[0].mail.text).toContain("再設定");
  });

  it("Stripe の求めの知らせには、生産者の画面の入口へのリンクを入れる(IF-083。ログインのページではない)", async () => {
    const producer = await createProducer(db, {
      stripeAccountId: `acct_${randomUUID().replaceAll("-", "")}`,
    });
    const notificationId = randomUUID();
    const { data: outcome, error } = await db.rpc(
      "producer_sync_stripe_account",
      {
        p_producer_id: producer.producerId,
        p_expected_version: 0,
        p_payments_enabled: false,
        p_requirements_due: true,
        p_notification_id: notificationId,
      },
    );
    expect(error).toBeNull();
    expect(outcome).toBe("notified");
    const { mailSender, delivered } = fakeMailSender();
    const deps = createTestNotificationDeps(db, {
      mailSender,
      allowedRecipients: [producer.email],
    });

    expect(await sendNotification(deps, notificationId)).toBe("sent");

    expect(delivered[0].mail.to).toBe(producer.email);
    expect(delivered[0].mail.text).toContain(`${testSiteUrl}/producer`);
    expect(delivered[0].mail.text).not.toContain(`${testSiteUrl}/login`);
  });

  it("生産者のページを公開停止にした通知には、記録に残した理由と、生産者の情報の画面へのリンクを入れる(IF-111、FR-302)", async () => {
    const producer = await createProducer(db);
    const notificationId = await addProducerPageHideNotice(
      db,
      producer.producerId,
      { action: "hidden", reason: "カバー画像を差し替えてください。\n2行目" },
    );
    const { mailSender, delivered } = fakeMailSender();
    const deps = createTestNotificationDeps(db, {
      mailSender,
      allowedRecipients: [producer.email],
    });

    expect(await sendNotification(deps, notificationId)).toBe("sent");

    expect(delivered[0].mail.to).toBe(producer.email);
    expect(delivered[0].mail.subject).toContain("公開停止にしました");
    expect(delivered[0].mail.text).toContain(
      "理由:\nカバー画像を差し替えてください。\n2行目",
    );
    expect(delivered[0].mail.text).toContain(`${testSiteUrl}/producer/profile`);
    expect(delivered[0].mail.text).toContain(`${testSiteUrl}/producer-terms`);
  });

  it("生産者のページの公開停止を解除した通知には、理由と、記録に残した足りない項目を入れる(IF-111、FR-306)", async () => {
    const producer = await createProducer(db);
    const notificationId = await addProducerPageHideNotice(
      db,
      producer.producerId,
      {
        action: "unhidden",
        reason: "修正を確認しました。",
        missingFields: ["cover_photo", "introduction"],
      },
    );
    const { mailSender, delivered } = fakeMailSender();
    const deps = createTestNotificationDeps(db, {
      mailSender,
      allowedRecipients: [producer.email],
    });

    expect(await sendNotification(deps, notificationId)).toBe("sent");

    expect(delivered[0].mail.to).toBe(producer.email);
    expect(delivered[0].mail.subject).toContain("公開停止を解除しました");
    expect(delivered[0].mail.text).toContain("理由:\n修正を確認しました。");
    expect(delivered[0].mail.text).toContain("まだ準備中です");
    expect(delivered[0].mail.text).toContain("カバー画像、紹介文");
  });

  it("森びとが公開していたページの公開停止を解除した通知には、公開に戻ったことを入れる(IF-111、FR-306)", async () => {
    const producer = await createProducer(db);
    const notificationId = await addProducerPageHideNotice(
      db,
      producer.producerId,
      {
        action: "unhidden",
        reason: "修正を確認しました。",
        missingFields: [],
        pagePublished: true,
      },
    );
    const { mailSender, delivered } = fakeMailSender();
    const deps = createTestNotificationDeps(db, {
      mailSender,
      allowedRecipients: [producer.email],
    });

    expect(await sendNotification(deps, notificationId)).toBe("sent");

    expect(delivered[0].mail.text).toContain("公開に戻りました");
    expect(delivered[0].mail.text).not.toContain("まだ準備中です");
  });

  it("商品を公開停止にした通知には、記録に残した商品の名前と理由と、商品の更新の画面へのリンクを入れる(IF-082、FR-180)", async () => {
    const producer = await createProducer(db);
    const productId = await createProduct(producer.producerId, {
      name: "今の名前",
      status: "published",
    });
    const notificationId = await addProductHideNotice(
      db,
      {
        productId,
        producerId: producer.producerId,
        name: "公開停止にしたときの名前",
      },
      { action: "hidden", reason: "アレルギーの表示がありません。\n2行目" },
    );
    const { mailSender, delivered } = fakeMailSender();
    const deps = createTestNotificationDeps(db, {
      mailSender,
      allowedRecipients: [producer.email],
    });

    expect(await sendNotification(deps, notificationId)).toBe("sent");

    expect(delivered[0].mail.to).toBe(producer.email);
    // 商品の名前は、記録に残した、公開停止にしたときの名前である(IF-105)。
    expect(delivered[0].mail.subject).toBe(
      "【森町マルシェ】商品「公開停止にしたときの名前」を公開停止にしました",
    );
    expect(delivered[0].mail.text).toContain(
      "理由:\nアレルギーの表示がありません。\n2行目",
    );
    expect(delivered[0].mail.text).toContain(
      `${testSiteUrl}/producer/products/${productId}`,
    );
    expect(delivered[0].mail.text).toContain(`${testSiteUrl}/producer-terms`);
  });

  it("公開停止を追加した通知と、ほかの公開停止が残っている解除の通知は、記録に残した件数で、文面を変える(IF-082、IF-111。Issue #492)", async () => {
    const producer = await createProducer(db);
    const productId = await createProduct(producer.producerId, {
      name: "りんご",
      status: "published",
    });
    const product = {
      productId,
      producerId: producer.producerId,
      name: "りんご",
    };
    const added = await addProductHideNotice(db, product, {
      action: "hidden",
      reason: "写真に別の商品が写っています。",
      openHidesAfter: 2,
    });
    const remaining = await addProductHideNotice(db, product, {
      action: "unhidden",
      reason: "表示の修正を確認しました。",
      restoredStatus: "published",
      restoredSalesStopped: false,
      openHidesAfter: 1,
    });
    const pageAdded = await addProducerPageHideNotice(db, producer.producerId, {
      action: "hidden",
      reason: "紹介文を直してください。",
      openHidesAfter: 2,
    });
    const pageRemaining = await addProducerPageHideNotice(
      db,
      producer.producerId,
      {
        action: "unhidden",
        reason: "カバー画像の修正を確認しました。",
        missingFields: [],
        pagePublished: true,
        openHidesAfter: 1,
      },
    );
    const { mailSender, delivered } = fakeMailSender();
    const deps = createTestNotificationDeps(db, {
      mailSender,
      allowedRecipients: [producer.email],
    });

    for (const id of [added, remaining, pageAdded, pageRemaining]) {
      expect(await sendNotification(deps, id)).toBe("sent");
    }

    expect(delivered[0].mail.subject).toBe(
      "【森町マルシェ】商品「りんご」の公開停止の理由を追加しました",
    );
    expect(delivered[0].mail.text).toContain(
      "解除されていない公開停止は、2件です。",
    );
    expect(delivered[1].mail.subject).toBe(
      "【森町マルシェ】商品「りんご」の公開停止を1件、解除しました",
    );
    expect(delivered[1].mail.text).toContain("まだ1件あります");
    expect(delivered[1].mail.text).not.toContain(
      "商品は、お客さんに表示されています。",
    );
    expect(delivered[2].mail.subject).toBe(
      "【森町マルシェ】あなたのページの公開停止の理由を追加しました",
    );
    expect(delivered[3].mail.subject).toBe(
      "【森町マルシェ】あなたのページの公開停止を1件、解除しました",
    );
    expect(delivered[3].mail.text).not.toContain("公開に戻りました");
  });

  it("商品の報告が届いた通知には、記録に残した商品の名前、種類、内容、答える期限と、答えるページへのリンクを入れ、だれが報告したかは入れない", async () => {
    const producer = await createProducer(db);
    const reporter = await createMember(db);
    const productId = await createProduct(producer.producerId, {
      name: "今の名前",
      status: "published",
    });
    const { reportId, notificationId } = await addProductReport({
      productId,
      producerId: producer.producerId,
      name: "報告したときの名前",
      reporterMemberId: reporter.memberId,
      kind: "safety",
      body: "期限の表示がありません。\n2行目",
      reportedAt: new Date("2026-12-30T03:00:00Z"),
    });
    const { mailSender, delivered } = fakeMailSender();
    const deps = createTestNotificationDeps(db, {
      mailSender,
      allowedRecipients: [producer.email],
    });

    expect(await sendNotification(deps, notificationId)).toBe("sent");

    const { mail } = delivered[0];
    expect(mail.to).toBe(producer.email);
    expect(mail.subject).toBe(
      "【森町マルシェ】商品「報告したときの名前」について、お客さんから報告が届きました",
    );
    expect(mail.text).toContain("報告の種類: 安全に関わること");
    expect(mail.text).toContain("答える期限: 1月2日 23:59");
    expect(mail.text).toContain("報告の内容:\n期限の表示がありません。\n2行目");
    expect(mail.text).toContain(`/producer/reports/${reportId}`);
    expect(`${mail.subject}${mail.text}`).not.toContain(reporter.email);
  });

  it("気づいた点を伝える通知には、記録に残した商品の名前と内容と、商品の更新の画面へのリンクを入れる", async () => {
    const producer = await createProducer(db);
    const productId = await createProduct(producer.producerId, {
      name: "今の名前",
      status: "published",
    });
    const notificationId = await addProductAdminNote(
      db,
      {
        productId,
        producerId: producer.producerId,
        name: "伝えたときの名前",
      },
      "内容量が、名前と説明で違います。\n2行目",
    );
    const { mailSender, delivered } = fakeMailSender();
    const deps = createTestNotificationDeps(db, {
      mailSender,
      allowedRecipients: [producer.email],
    });

    expect(await sendNotification(deps, notificationId)).toBe("sent");

    expect(delivered[0].mail.to).toBe(producer.email);
    // 商品の名前は、記録に残した、伝えたときの名前である(IF-105)。
    expect(delivered[0].mail.subject).toBe(
      "【森町マルシェ】商品「伝えたときの名前」について、気づいた点をお伝えします",
    );
    expect(delivered[0].mail.text).toContain(
      "気づいた点:\n内容量が、名前と説明で違います。\n2行目",
    );
    expect(delivered[0].mail.text).toContain(
      "修正するかどうかは、あなたが決めてください。",
    );
    expect(delivered[0].mail.text).toContain(
      `${testSiteUrl}/producer/products/${productId}`,
    );
  });

  it("商品の公開停止を解除した通知には、理由と、記録に残した、解除したときの商品の状態を入れる(IF-082、FR-224)", async () => {
    const producer = await createProducer(db);
    const productId = await createProduct(producer.producerId, {
      name: "りんご",
      status: "published",
    });
    const product = {
      productId,
      producerId: producer.producerId,
      name: "りんご",
    };
    const selling = await addProductHideNotice(db, product, {
      action: "unhidden",
      reason: "修正を確認しました。",
      restoredStatus: "published",
      restoredSalesStopped: false,
    });
    const archived = await addProductHideNotice(db, product, {
      action: "unhidden",
      reason: "修正を確認しました。",
      restoredStatus: "archived",
      restoredSalesStopped: true,
    });
    const { mailSender, delivered } = fakeMailSender();
    const deps = createTestNotificationDeps(db, {
      mailSender,
      allowedRecipients: [producer.email],
    });

    expect(await sendNotification(deps, selling)).toBe("sent");
    expect(await sendNotification(deps, archived)).toBe("sent");

    expect(delivered[0].mail.to).toBe(producer.email);
    expect(delivered[0].mail.subject).toBe(
      "【森町マルシェ】商品「りんご」の公開停止を解除しました",
    );
    expect(delivered[0].mail.text).toContain("理由:\n修正を確認しました。");
    expect(delivered[0].mail.text).toContain(
      "商品は、お客さんに表示されています。",
    );
    expect(delivered[0].mail.text).not.toContain("注文を受け付けています");
    expect(delivered[0].mail.text).toContain(
      `${testSiteUrl}/producer/products/${productId}`,
    );
    expect(delivered[1].mail.text).toContain("非公開のため");
    expect(delivered[1].mail.text).not.toContain("注文を受け付けています");
  });

  it("会員に登録できない知らせは、管理者のメールアドレスに送る(IF-085)", async () => {
    const staff = await createStaff(db);
    const id = randomUUID();
    const recorded = await db.rpc(
      "notification_record_member_registration_refused",
      { p_notification_id: id, p_admin_id: staff.adminId },
    );
    expect(recorded.error).toBeNull();
    const { mailSender, delivered } = fakeMailSender();
    const deps = createTestNotificationDeps(db, {
      mailSender,
      allowedRecipients: [staff.email],
    });

    expect(await sendNotification(deps, id)).toBe("sent");

    expect(delivered[0].mail.to).toBe(staff.email);
    expect(delivered[0].mail.text).toContain("会員に登録できません");
  });

  it("外したスタッフへの、会員に登録できない知らせは、送らない(FR-205、IF-106)", async () => {
    const staff = await createStaff(db, { removed: true });
    const id = randomUUID();
    const recorded = await db.rpc(
      "notification_record_member_registration_refused",
      { p_notification_id: id, p_admin_id: staff.adminId },
    );
    expect(recorded.error).toBeNull();
    const { mailSender, delivered } = fakeMailSender();
    const deps = createTestNotificationDeps(db, {
      mailSender,
      allowedRecipients: [staff.email],
    });

    expect(await sendNotification(deps, id)).toBe("no_longer_needed");
    expect(delivered).toHaveLength(0);
  });

  it("2段階認証の手段の登録と削除の知らせは、本人のメールアドレスに、別々の文面で送る(IF-089、FR-228)", async () => {
    const staff = await createStaff(db);
    const member = await createMember(db);
    const registeredId = randomUUID();
    const removedId = randomUUID();
    const inserted = await db.from("sent_notifications").insert([
      {
        id: registeredId,
        kind: "second_factor_registered",
        recipient_admin_id: staff.adminId,
        second_factor_id: randomUUID(),
      },
      {
        id: removedId,
        kind: "second_factor_removed",
        recipient_member_id: member.memberId,
        second_factor_id: randomUUID(),
      },
    ]);
    expect(inserted.error).toBeNull();
    const { mailSender, delivered } = fakeMailSender();
    const deps = createTestNotificationDeps(db, {
      mailSender,
      allowedRecipients: [staff.email, member.email],
    });

    expect(await sendNotification(deps, registeredId)).toBe("sent");
    expect(await sendNotification(deps, removedId)).toBe("sent");

    expect(delivered[0].mail.to).toBe(staff.email);
    expect(delivered[0].mail.subject).toContain("登録されました");
    expect(delivered[1].mail.to).toBe(member.email);
    expect(delivered[1].mail.subject).toContain("削除されました");
    expect(delivered[1].mail.text).toContain("再設定");
  });

  it("送った日時があれば、送らない", async () => {
    const application = await createApplication(db);
    const { mailSender, delivered } = fakeMailSender();
    const deps = createTestNotificationDeps(db, {
      mailSender,
      allowedRecipients: [application.email],
    });

    await sendNotification(deps, application.notificationId);
    expect(await sendNotification(deps, application.notificationId)).toBe(
      "already_sent",
    );

    expect(delivered).toHaveLength(1);
  });

  it("知らせがなければ、送らない", async () => {
    const { mailSender, delivered } = fakeMailSender();
    const deps = createTestNotificationDeps(db, {
      mailSender,
      allowedRecipients: [],
    });

    expect(
      await sendNotification(deps, "00000000-0000-4000-8000-000000000000"),
    ).toBe("not_found");
    expect(delivered).toHaveLength(0);
  });

  it("リンクの期限を過ぎていたら、送らず、送らないと決めた日時を入れる(IF-106)", async () => {
    const createdAt = new Date(Date.now() - 2 * hour);
    const application = await createApplication(db, {
      createdAt,
      expiresAt: new Date(createdAt.getTime() + hour),
    });
    const { mailSender, delivered } = fakeMailSender();
    const deps = createTestNotificationDeps(db, {
      mailSender,
      allowedRecipients: [application.email],
    });

    expect(await sendNotification(deps, application.notificationId)).toBe(
      "no_longer_needed",
    );

    expect(delivered).toHaveLength(0);
    const record = await findNotification(db, application.notificationId);
    expect(record.sent_at).toBeNull();
    expect(record.skipped_at).not.toBeNull();
  });

  it("開発と検証の環境では、送ってよい宛先にないときは、送らず、送らないと決めた日時を入れる(OPS-011)", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const application = await createApplication(db);
    const { mailSender, delivered } = fakeMailSender();
    const deps = createTestNotificationDeps(db, {
      mailSender,
      allowedRecipients: ["other@example.com"],
    });

    expect(await sendNotification(deps, application.notificationId)).toBe(
      "recipient_not_allowed",
    );

    expect(delivered).toHaveLength(0);
    const record = await findNotification(db, application.notificationId);
    expect(record.sent_at).toBeNull();
    expect(record.skipped_at).not.toBeNull();
  });

  it("送らないと決めた知らせは、送ってよい宛先に変わっても、送らない", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const application = await createApplication(db);
    const { mailSender, delivered } = fakeMailSender();
    const notAllowed = createTestNotificationDeps(db, {
      mailSender,
      allowedRecipients: [],
    });
    const allowed = createTestNotificationDeps(db, {
      mailSender,
      allowedRecipients: [application.email],
    });

    await sendNotification(notAllowed, application.notificationId);
    expect(await sendNotification(allowed, application.notificationId)).toBe(
      "already_skipped",
    );

    expect(delivered).toHaveLength(0);
  });

  it("送れなかったときは、送った日時も、送らないと決めた日時も入れず、例外も投げない(IF-105)", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const application = await createApplication(db);
    const { mailSender } = fakeMailSender(() => "rate_limit_exceeded");
    const deps = createTestNotificationDeps(db, {
      mailSender,
      allowedRecipients: [application.email],
    });

    expect(await sendNotification(deps, application.notificationId)).toBe(
      "failed",
    );

    const record = await findNotification(db, application.notificationId);
    expect(record.sent_at).toBeNull();
    expect(record.skipped_at).toBeNull();
  });

  it("宛先を受け付けられなかったときは、届かなかった日時を入れ、送った日時は入れない(IF-107)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const application = await createApplication(db);
    const { mailSender, delivered } = fakeMailSender(
      () => "recipient_rejected",
    );
    const now = new Date();
    const deps = createTestNotificationDeps(db, {
      mailSender,
      allowedRecipients: [application.email],
      now: () => now,
    });

    expect(await sendNotification(deps, application.notificationId)).toBe(
      "undelivered",
    );

    expect(delivered).toHaveLength(0);
    const record = await findNotification(db, application.notificationId);
    expect(new Date(record.undelivered_at ?? 0)).toEqual(now);
    expect(record.sent_at).toBeNull();
    expect(record.skipped_at).toBeNull();
  });

  it("届かなかった知らせは、もう一度送らない", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const application = await createApplication(db);
    const rejecting = fakeMailSender(() => "recipient_rejected");
    const accepting = fakeMailSender();
    const allowedRecipients = [application.email];

    await sendNotification(
      createTestNotificationDeps(db, {
        mailSender: rejecting.mailSender,
        allowedRecipients,
      }),
      application.notificationId,
    );
    expect(
      await sendNotification(
        createTestNotificationDeps(db, {
          mailSender: accepting.mailSender,
          allowedRecipients,
        }),
        application.notificationId,
      ),
    ).toBe("already_undelivered");

    expect(accepting.delivered).toHaveLength(0);
  });

  it("宛先の読み取りが失敗しても、例外を投げない(もとになった操作を止めない)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const application = await createApplication(db);
    const { mailSender, delivered } = fakeMailSender();
    const deps = createTestNotificationDeps(db, {
      mailSender,
      allowedRecipients: [application.email],
    });
    deps.recipients = {
      getRegistrationConfirmationRecipient: async () => {
        throw new Error("データベースに接続できない");
      },
      getMemberRecipient: async () => null,
      getPasswordResetRecipient: async () => null,
      getAdminRecipient: async () => null,
      getSecondFactorEnrollmentRecipient: async () => null,
      getProducerInvitationRecipient: async () => null,
      getProducerStripeNoticeRecipient: async () => null,
      getProducerPageHideNoticeRecipient: async () => null,
      getProductHideNoticeRecipient: async () => null,
      getProductAdminNoteRecipient: async () => null,
      getProductHideUnresolvedRecipient: async () => null,
      getProducerPageHideUnresolvedRecipient: async () => null,
      getProductReportRecipient: async () => null,
    };

    expect(await sendNotification(deps, application.notificationId)).toBe(
      "failed",
    );
    expect(delivered).toHaveLength(0);
  });
});
