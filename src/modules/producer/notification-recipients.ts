import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

import { PRODUCER_INVITATION_PATH } from "./invitations";
import type { PagePublishField } from "./page";
import { type PageHideAction, toMissingPublishFields } from "./page-hide";

// 「知らせ」が、送るときに宛先と中身を読むための読み取り(基本設計書の IF-057、SYS-043)。
// 生産者の招待(ENT-006)のデータを持つのは「生産者」である(SYS-034)。

export type ProducerReadDeps = {
  db: SupabaseClient<Database>;
  // リンクの URL は「会員とログイン」が作る(SYS-049)。
  expiringLinkUrl: (path: string, linkId: string) => string;
  // 会員のメールアドレスは「会員とログイン」が読む(SYS-043)。
  getMemberRecipient: (memberId: string) => Promise<{ to: string } | null>;
  now: () => Date;
};

export type ProducerInvitationRecipient = { to: string; inviteUrl: string };

// 生産者の招待のメール(IF-090)の宛先と、招待を受ける画面(SCR-032)のリンク。
// リンクが使えないとき(期限を過ぎた、使った、送り直しや取り消しで使えなくした)と、招待が受けられたか取り消されたときは、
// null を返す。null のときは、メールを送らない(IF-106)。期限は、確かめるときに、期限そのもので決める(AUTH-016)。
export async function getProducerInvitationRecipient(
  deps: ProducerReadDeps,
  linkId: string,
): Promise<ProducerInvitationRecipient | null> {
  const { data: link, error } = await deps.db
    .from("expiring_links")
    .select("id, producer_invitation_id")
    .eq("id", linkId)
    .eq("purpose", "producer_invitation")
    .is("used_at", null)
    .is("revoked_at", null)
    .gt("expires_at", deps.now().toISOString())
    .maybeSingle();
  if (error) {
    throw error;
  }
  // 招待のリンクは、必ず招待を指す(表の決まり expiring_links_target_check)。
  if (!link?.producer_invitation_id) {
    return null;
  }

  const { data: invitation, error: invitationError } = await deps.db
    .from("producer_invitations")
    .select("email")
    .eq("id", link.producer_invitation_id)
    .is("accepted_at", null)
    .is("cancelled_at", null)
    .maybeSingle();
  if (invitationError) {
    throw invitationError;
  }
  // まだ受けられていない招待は、必ずメールアドレスを持つ(表の決まり producer_invitations_email_kept_check)。
  if (!invitation?.email) {
    return null;
  }
  return {
    to: invitation.email,
    inviteUrl: deps.expiringLinkUrl(PRODUCER_INVITATION_PATH, link.id),
  };
}

// Stripe の求めと、受け付けが止まった知らせ(IF-083)の宛先と、伝える中身。中身は、知らせを記録したときの状態である
// (producer_stripe_notices。送り直しでも同じ文面にするため。IF-105)。
// 宛先は、生産者の会員のメールアドレスである。会員を読めないとき(退会した会員)は null を返し、メールを送らない。
// 生産者の役割が外れた生産者には、登録したメールアドレス(ENT-005)に送る(ADR-0012 の「影響とリスク」)。
// 役割が外れるとき(TRN-041)に、そのメールアドレスを生産者に写す作りは、生産者の退会で作る。
export type ProducerStripeNoticeRecipient = {
  to: string;
  paymentsEnabled: boolean;
  requirementsDue: boolean;
  deadline: string | null;
  payoutsEnabled: boolean;
};

export async function getProducerStripeNoticeRecipient(
  deps: ProducerReadDeps,
  notificationId: string,
): Promise<ProducerStripeNoticeRecipient | null> {
  const { data: notice, error } = await deps.db
    .from("producer_stripe_notices")
    .select(
      "payments_enabled, requirements_due, requirements_deadline, payouts_enabled, producers (member_id)",
    )
    .eq("notification_id", notificationId)
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!notice?.producers) {
    return null;
  }
  const recipient = await deps.getMemberRecipient(notice.producers.member_id);
  if (!recipient) {
    return null;
  }
  return {
    to: recipient.to,
    paymentsEnabled: notice.payments_enabled,
    requirementsDue: notice.requirements_due,
    deadline: notice.requirements_deadline,
    payoutsEnabled: notice.payouts_enabled,
  };
}

// 生産者のページの公開停止と、解除した通知(IF-111)の宛先と、伝える中身。中身は、公開停止の記録(ENT-037)から読む。
// 理由と、解除したときに生産者がページを公開していたか、足りなかった公開の項目は、記録したときの値である(送り直しでも同じ文面にするため。IF-105)。
// 宛先は、生産者の会員のメールアドレスである。会員を読めないとき(退会した会員)は null を返し、メールを送らない。
export type ProducerPageHideNoticeRecipient = {
  to: string;
  action: PageHideAction;
  reason: string;
  // 解除したときに、生産者がページを公開していたか。公開していたページは、解除すると公開に戻っている(FR-305)。公開停止にした通知では false。
  pagePublished: boolean;
  // 解除したときに、公開の5つの項目(FR-294)のうち足りなかった項目。公開していたページでは、空である。
  missingFields: PagePublishField[];
  // この操作のあとの、解除されていない公開停止の件数。公開停止にした通知では、2以上なら、追加である。
  // 解除した通知では、1以上なら、ページは、まだ準備中の表示のままである。
  openHidesAfter: number;
};

export async function getProducerPageHideNoticeRecipient(
  deps: ProducerReadDeps,
  notificationId: string,
): Promise<ProducerPageHideNoticeRecipient | null> {
  const { data: record, error } = await deps.db
    .from("producer_page_hide_records")
    .select(
      "action, reason, missing_fields, page_published, open_hides_after, producers (member_id)",
    )
    .eq("notification_id", notificationId)
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!record?.producers) {
    return null;
  }
  if (record.action !== "hidden" && record.action !== "unhidden") {
    throw new Error(`公開停止の記録の操作が分かりません: ${record.action}`);
  }
  const recipient = await deps.getMemberRecipient(record.producers.member_id);
  if (!recipient) {
    return null;
  }
  return {
    to: recipient.to,
    action: record.action,
    reason: record.reason,
    pagePublished: record.page_published ?? false,
    missingFields: toMissingPublishFields(record.missing_fields),
    openHidesAfter: record.open_hides_after,
  };
}

// 生産者のページの公開停止で、修正が済んでいないことを伝える通知(IF-113)の宛先と、伝える中身。中身は、記録から読む。
// reason は、その公開停止の理由、body は、管理者が入れた内容である(送り直しでも同じ文面にするため。IF-105)。
// 宛先は、生産者の会員のメールアドレスである。会員を読めないとき(退会した会員)は null を返し、メールを送らない。
export type ProducerPageHideUnresolvedRecipient = {
  to: string;
  reason: string;
  body: string;
};

export async function getProducerPageHideUnresolvedRecipient(
  deps: ProducerReadDeps,
  notificationId: string,
): Promise<ProducerPageHideUnresolvedRecipient | null> {
  const { data: record, error } = await deps.db
    .from("producer_page_hide_unresolved_notes")
    .select("body, producers (member_id), producer_page_hide_records (reason)")
    .eq("notification_id", notificationId)
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!record?.producers || !record.producer_page_hide_records) {
    return null;
  }
  const recipient = await deps.getMemberRecipient(record.producers.member_id);
  if (!recipient) {
    return null;
  }
  return {
    to: recipient.to,
    reason: record.producer_page_hide_records.reason,
    body: record.body,
  };
}

// 生産者に送る通知の宛先。ほかのモジュールが持つ通知(商品の公開停止と、解除した通知。IF-082)が、宛先を読むのに使う(SYS-043)。
// 宛先は、生産者の会員のメールアドレスである。記録にない生産者と、会員を読めないとき(退会した会員)は null を返す。
export async function getProducerRecipient(
  deps: Pick<ProducerReadDeps, "db" | "getMemberRecipient">,
  producerId: string,
): Promise<{ to: string } | null> {
  const { data: producer, error } = await deps.db
    .from("producers")
    .select("member_id")
    .eq("id", producerId)
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!producer) {
    return null;
  }
  return deps.getMemberRecipient(producer.member_id);
}
