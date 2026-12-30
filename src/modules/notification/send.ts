import { type MailSender, RECIPIENT_REJECTED } from "./mail-sender";
import { isAllowedRecipient, type RecipientPolicy } from "./recipient-policy";
import type { NotificationRecord, NotificationStore } from "./store";
import {
  alreadyRegisteredMail,
  type Mail,
  type PageMissingField,
  memberRegistrationRefusedMail,
  passwordResetMail,
  producerInvitationMail,
  producerPageHiddenMail,
  producerPageHideUnresolvedMail,
  producerPageUnhiddenMail,
  productAdminNoteMail,
  productHiddenMail,
  productHideUnresolvedMail,
  productReportMail,
  productUnhiddenMail,
  producerStripeRequirementsMail,
  registrationConfirmationMail,
  secondFactorAllRemovedMail,
  secondFactorEnrollmentMail,
  secondFactorRegisteredMail,
  secondFactorRemovedMail,
} from "./templates";

// 知らせを送る(基本設計書の SYS-040、SYS-047)。
// 知らせは、もとになった出来事と同じ書き込みで、送る前のものとして記録してある。送れたときに、送った日時を入れる。
// 送れなかったものは、5分ごとの期限で動く処理が、同じ鍵で送り直す(IF-105、OPS-035)。
// 送らないと決めた知らせ(意味がなくなった、送ってよい宛先にない)には、その日時を入れ、送り直しの対象から外す。
// 外さないと、送れない知らせが、1回に送り直す件数の上限を埋め続け、あとの知らせが送り直されなくなる。
// 届かなかった知らせ(メールを送るサービスが宛先を受け付けなかった)にも、その日時を入れ、送り直さない(IF-107)。

// 1回の呼び出しで送り直す件数の上限(OPS-031)。残りは、次の回に回す。
export const RESEND_LIMIT = 20;

// 宛先と中身は、宛先が指す記録を持つモジュールから、送るときに読む(IF-057)。
export type RecipientReader = {
  getRegistrationConfirmationRecipient(
    linkId: string,
  ): Promise<{ to: string; confirmUrl: string } | null>;
  getMemberRecipient(memberId: string): Promise<{ to: string } | null>;
  getPasswordResetRecipient(
    linkId: string,
  ): Promise<{ to: string; resetUrl: string } | null>;
  getAdminRecipient(adminId: string): Promise<{ to: string } | null>;
  getSecondFactorEnrollmentRecipient(
    linkId: string,
  ): Promise<{ to: string; enrollUrl: string } | null>;
  getProducerInvitationRecipient(
    linkId: string,
  ): Promise<{ to: string; inviteUrl: string } | null>;
  // 中身は、知らせを記録したときの状態である(送り直しでも同じ文面にするため。IF-105)。
  getProducerStripeNoticeRecipient(notificationId: string): Promise<{
    to: string;
    paymentsEnabled: boolean;
    requirementsDue: boolean;
    deadline: string | null;
    payoutsEnabled: boolean;
  } | null>;
  // 中身は、公開停止の記録(ENT-037)に残した、理由と、解除したときに生産者がページを公開していたか、足りなかった公開の項目である(IF-105)。
  getProducerPageHideNoticeRecipient(notificationId: string): Promise<{
    to: string;
    action: "hidden" | "unhidden";
    reason: string;
    pagePublished: boolean;
    missingFields: PageMissingField[];
    openHidesAfter: number;
  } | null>;
  // 中身は、商品の公開停止の記録(ENT-012)に残した、商品の名前、理由、解除したときの商品の状態である(IF-105)。
  getProductHideNoticeRecipient(notificationId: string): Promise<{
    to: string;
    action: "hidden" | "unhidden";
    productId: string;
    productName: string;
    reason: string;
    archived: boolean;
    salesStopped: boolean;
    openHidesAfter: number;
  } | null>;
  // 中身は、気づいた点の記録に残した、商品の名前と内容である(IF-105)。
  getProductAdminNoteRecipient(notificationId: string): Promise<{
    to: string;
    productId: string;
    productName: string;
    body: string;
  } | null>;
  // 中身は、修正が済んでいないことを伝えた記録に残した、商品の名前と内容と、その公開停止の理由である(IF-105)。
  getProductHideUnresolvedRecipient(notificationId: string): Promise<{
    to: string;
    productId: string;
    productName: string;
    reason: string;
    body: string;
  } | null>;
  getProducerPageHideUnresolvedRecipient(notificationId: string): Promise<{
    to: string;
    reason: string;
    body: string;
  } | null>;
  // 中身は、商品の報告の記録に残した、商品の名前、種類、内容と、答える期限である(IF-105)。だれが報告したかは、入らない。
  getProductReportRecipient(notificationId: string): Promise<{
    to: string;
    reportId: string;
    productName: string;
    kindLabel: string;
    body: string;
    answerDue: string;
  } | null>;
};

export type NotificationDeps = {
  store: NotificationStore;
  mailSender: MailSender;
  recipients: RecipientReader;
  recipientPolicy: RecipientPolicy;
  siteUrl: string;
  now: () => Date;
};

export type SendOutcome =
  | "sent"
  | "already_sent"
  | "already_skipped"
  | "not_found"
  | "no_longer_needed"
  | "recipient_not_allowed"
  | "undelivered"
  | "already_undelivered"
  | "failed";

// 出来事のすぐあとに、1件を送る。メールを送れなくても、もとになった操作は成り立つため、例外を投げない(IF-105)。
export async function sendNotification(
  deps: NotificationDeps,
  id: string,
): Promise<SendOutcome> {
  try {
    const notification = await deps.store.find(id);
    if (!notification) {
      return "not_found";
    }
    if (notification.sent_at) {
      return "already_sent";
    }
    if (notification.skipped_at) {
      return "already_skipped";
    }
    if (notification.undelivered_at) {
      return "already_undelivered";
    }
    return await deliver(deps, notification);
  } catch (error) {
    logFailure(id, error);
    return "failed";
  }
}

// 送れていない知らせを、古い順に、1件ずつ送り直す。1件が失敗しても、残りは続ける。
export async function resendUnsentNotifications(
  deps: NotificationDeps,
  limit: number = RESEND_LIMIT,
): Promise<SendOutcome[]> {
  const notifications = await deps.store.listUnsent(limit);
  const outcomes: SendOutcome[] = [];
  for (const notification of notifications) {
    try {
      outcomes.push(await deliver(deps, notification));
    } catch (error) {
      logFailure(notification.id, error);
      outcomes.push("failed");
    }
  }
  return outcomes;
}

async function deliver(
  deps: NotificationDeps,
  notification: NotificationRecord,
): Promise<SendOutcome> {
  const mail = await compose(deps, notification);
  if (!mail) {
    // 意味がなくなった知らせ(期限を過ぎたリンクのメールなど)は、送らない(IF-106)。
    await markSkipped(deps, notification.id);
    return "no_longer_needed";
  }
  if (!isAllowedRecipient(deps.recipientPolicy, mail.to)) {
    // 宛先は個人情報のため、ログには知らせの id だけを出す。
    console.warn(
      `知らせ ${notification.id} は、送ってよい宛先にないため、送らない(OPS-011)`,
    );
    await markSkipped(deps, notification.id);
    return "recipient_not_allowed";
  }

  const result = await deps.mailSender.send(mail, notification.id);
  if (!result.ok && result.reason === RECIPIENT_REJECTED) {
    // 宛先を受け付けなかった。送り直しても届かないため、届かなかった日時を入れ、送り直さない(IF-107)。
    console.error(
      `知らせ ${notification.id} は、メールを送るサービスが宛先を受け付けなかったため、届かなかった`,
    );
    try {
      await deps.store.markUndelivered(notification.id, deps.now());
    } catch (error) {
      // 日時を記録できなかったときは、次の回の送り直しで、もう一度送り、同じ応答なら記録する。
      logFailure(notification.id, error);
    }
    return "undelivered";
  }
  if (!result.ok) {
    // 同じ鍵で中身が違う(invalid_idempotent_request)ときは、鍵が残る24時間は受け付けられないため、誤りとして出す。
    // 送らないとは決めない。鍵が消えたあとの送り直しで、届くためである(IF-105)。
    // ほかの失敗(429、5xx、通信の失敗、処理中の同じ鍵)も、次の回に送り直す。
    const log =
      result.reason === "invalid_idempotent_request"
        ? console.error
        : console.warn;
    log(`知らせ ${notification.id} を送れなかった: ${result.reason}`);
    return "failed";
  }

  try {
    await deps.store.markSent(notification.id, deps.now());
  } catch (error) {
    // 送れたが、日時を記録できなかった。次の回に送り直すが、同じ鍵のため、24時間は二重に届かない(IF-105)。
    logFailure(notification.id, error);
  }
  return "sent";
}

// 日時を記録できなくても、結果は変えない。次の回に、もう一度、送らないと決める。
async function markSkipped(deps: NotificationDeps, id: string): Promise<void> {
  try {
    await deps.store.markSkipped(id, deps.now());
  } catch (error) {
    logFailure(id, error);
  }
}

async function compose(
  deps: NotificationDeps,
  notification: NotificationRecord,
): Promise<Mail | null> {
  switch (notification.kind) {
    case "registration_confirmation": {
      const recipient =
        await deps.recipients.getRegistrationConfirmationRecipient(
          requireRecipient(notification.recipient_link_id, notification),
        );
      return (
        recipient &&
        registrationConfirmationMail(recipient.to, recipient.confirmUrl)
      );
    }
    case "password_reset": {
      const recipient = await deps.recipients.getPasswordResetRecipient(
        requireRecipient(notification.recipient_link_id, notification),
      );
      return recipient && passwordResetMail(recipient.to, recipient.resetUrl);
    }
    case "already_registered": {
      const recipient = await deps.recipients.getMemberRecipient(
        requireRecipient(notification.recipient_member_id, notification),
      );
      return (
        recipient &&
        alreadyRegisteredMail(
          recipient.to,
          new URL("/login", deps.siteUrl).toString(),
        )
      );
    }
    case "member_registration_refused": {
      const recipient = await deps.recipients.getAdminRecipient(
        requireRecipient(notification.recipient_admin_id, notification),
      );
      return recipient && memberRegistrationRefusedMail(recipient.to);
    }
    case "second_factor_enrollment": {
      const recipient =
        await deps.recipients.getSecondFactorEnrollmentRecipient(
          requireRecipient(notification.recipient_link_id, notification),
        );
      return (
        recipient &&
        secondFactorEnrollmentMail(recipient.to, recipient.enrollUrl)
      );
    }
    case "second_factor_registered":
    case "second_factor_removed":
    case "second_factor_all_removed": {
      // 宛先は、会員か管理者のどちらか1つだけである(表の決まり sent_notifications_recipient_check と
      // sent_notifications_kind_recipient_check)。
      const recipient = notification.recipient_member_id
        ? await deps.recipients.getMemberRecipient(
            notification.recipient_member_id,
          )
        : await deps.recipients.getAdminRecipient(
            requireRecipient(notification.recipient_admin_id, notification),
          );
      if (!recipient) {
        return recipient;
      }
      switch (notification.kind) {
        case "second_factor_registered":
          return secondFactorRegisteredMail(recipient.to);
        case "second_factor_removed":
          return secondFactorRemovedMail(recipient.to);
        case "second_factor_all_removed":
          return secondFactorAllRemovedMail(recipient.to);
      }
    }
    case "producer_invitation": {
      const recipient = await deps.recipients.getProducerInvitationRecipient(
        requireRecipient(notification.recipient_link_id, notification),
      );
      return (
        recipient && producerInvitationMail(recipient.to, recipient.inviteUrl)
      );
    }
    case "producer_stripe_requirements": {
      // 宛先は生産者である(表の決まり sent_notifications_kind_recipient_check)。中身は、知らせの id で読む。
      requireRecipient(notification.recipient_producer_id, notification);
      const recipient = await deps.recipients.getProducerStripeNoticeRecipient(
        notification.id,
      );
      return (
        recipient &&
        producerStripeRequirementsMail(
          recipient.to,
          recipient,
          // 生産者の画面の入口(/producer。お知らせ)。Stripe が情報を求めている生産者に、売上の受け取りへの案内を示す。
          // ログインしていないときは、ログインのページを経て、ここに戻る。
          new URL("/producer", deps.siteUrl).toString(),
        )
      );
    }
    case "producer_page_hidden":
    case "producer_page_unhidden": {
      // 宛先は生産者である(表の決まり sent_notifications_kind_recipient_check)。中身は、通知の id で読む。
      requireRecipient(notification.recipient_producer_id, notification);
      const recipient =
        await deps.recipients.getProducerPageHideNoticeRecipient(
          notification.id,
        );
      if (!recipient) {
        return recipient;
      }
      // 生産者の情報の画面(SCR-039)。ログインしていないときは、ログインのページを経て、ここに戻る。
      const profileUrl = new URL("/producer/profile", deps.siteUrl).toString();
      return notification.kind === "producer_page_hidden"
        ? producerPageHiddenMail(
            recipient.to,
            recipient.reason,
            recipient.openHidesAfter,
            profileUrl,
            producerTermsUrl(deps.siteUrl),
          )
        : producerPageUnhiddenMail(
            recipient.to,
            recipient.reason,
            recipient.pagePublished,
            recipient.missingFields,
            recipient.openHidesAfter,
            profileUrl,
          );
    }
    case "product_hidden":
    case "product_unhidden": {
      // 宛先は生産者である(表の決まり sent_notifications_kind_recipient_check)。中身は、通知の id で読む。
      requireRecipient(notification.recipient_producer_id, notification);
      const recipient = await deps.recipients.getProductHideNoticeRecipient(
        notification.id,
      );
      if (!recipient) {
        return recipient;
      }
      // 商品の更新の画面(SCR-038)。ログインしていないときは、ログインのページを経て、ここに戻る。
      const productUrl = new URL(
        `/producer/products/${recipient.productId}`,
        deps.siteUrl,
      ).toString();
      return notification.kind === "product_hidden"
        ? productHiddenMail(
            recipient.to,
            recipient.productName,
            recipient.reason,
            recipient.openHidesAfter,
            productUrl,
            producerTermsUrl(deps.siteUrl),
          )
        : productUnhiddenMail(
            recipient.to,
            recipient.productName,
            recipient.reason,
            recipient,
            productUrl,
          );
    }
    case "product_admin_note": {
      // 宛先は生産者である(表の決まり sent_notifications_kind_recipient_check)。中身は、通知の id で読む。
      requireRecipient(notification.recipient_producer_id, notification);
      const recipient = await deps.recipients.getProductAdminNoteRecipient(
        notification.id,
      );
      if (!recipient) {
        return recipient;
      }
      // 商品の更新の画面(SCR-038)。ログインしていないときは、ログインのページを経て、ここに戻る。
      return productAdminNoteMail(
        recipient.to,
        recipient.productName,
        recipient.body,
        new URL(
          `/producer/products/${recipient.productId}`,
          deps.siteUrl,
        ).toString(),
      );
    }
    case "product_hide_unresolved": {
      // 宛先は生産者である(表の決まり sent_notifications_kind_recipient_check)。中身は、通知の id で読む。
      requireRecipient(notification.recipient_producer_id, notification);
      const recipient = await deps.recipients.getProductHideUnresolvedRecipient(
        notification.id,
      );
      if (!recipient) {
        return recipient;
      }
      // 商品の更新の画面(SCR-038)。ログインしていないときは、ログインのページを経て、ここに戻る。
      return productHideUnresolvedMail(
        recipient.to,
        recipient.productName,
        recipient.reason,
        recipient.body,
        new URL(
          `/producer/products/${recipient.productId}`,
          deps.siteUrl,
        ).toString(),
      );
    }
    case "producer_page_hide_unresolved": {
      // 宛先は生産者である(表の決まり sent_notifications_kind_recipient_check)。中身は、通知の id で読む。
      requireRecipient(notification.recipient_producer_id, notification);
      const recipient =
        await deps.recipients.getProducerPageHideUnresolvedRecipient(
          notification.id,
        );
      if (!recipient) {
        return recipient;
      }
      // 生産者の情報の画面(SCR-039)。ログインしていないときは、ログインのページを経て、ここに戻る。
      return producerPageHideUnresolvedMail(
        recipient.to,
        recipient.reason,
        recipient.body,
        new URL("/producer/profile", deps.siteUrl).toString(),
      );
    }
    case "product_report": {
      // 宛先は生産者である(表の決まり sent_notifications_kind_recipient_check)。中身は、通知の id で読む。
      requireRecipient(notification.recipient_producer_id, notification);
      const recipient = await deps.recipients.getProductReportRecipient(
        notification.id,
      );
      if (!recipient) {
        return recipient;
      }
      // 報告に答える画面。ログインしていないときは、ログインのページを経て、ここに戻る。
      return productReportMail(
        recipient.to,
        recipient,
        new URL(
          `/producer/reports/${recipient.reportId}`,
          deps.siteUrl,
        ).toString(),
      );
    }
  }
}

// 生産者向けの利用規約のページ。公開停止の通知に、基準のある場所として入れる(IF-082、IF-111)。
function producerTermsUrl(siteUrl: string): string {
  return new URL("/producer-terms", siteUrl).toString();
}

// 種類と宛先の組み合わせは、データベースの制約(sent_notifications_kind_recipient_check)で決まっている。
function requireRecipient(
  value: string | null,
  notification: NotificationRecord,
): string {
  if (!value) {
    throw new Error(
      `知らせ ${notification.id}(${notification.kind})に宛先がない`,
    );
  }
  return value;
}

function logFailure(id: string, error: unknown): void {
  console.error(`知らせ ${id} の処理に失敗した`, error);
}
