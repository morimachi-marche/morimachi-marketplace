import { randomUUID } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

import { createMember, createStaff } from "./account-fixtures";
import { openTestDatabase } from "./supabase";

// 生産者のテストの記録を作る道具。記録は、テストごとに、コードで作る(基本設計書の TST-023)。
// 生産者の表と招待の表は、シークレットキーから書けない(書き込みは関数で行う)。テストのために権限を足さず、
// データベースに直接接続して作る。

type Db = SupabaseClient<Database>;

export type Producer = {
  producerId: string;
  memberId: string;
  authUserId: string;
  email: string;
};

// 受けられた招待と、生産者の役割が付いた会員を作る。
export async function createProducer(
  db: Db,
  options: {
    createdAt?: Date;
    removed?: boolean;
    stripeAccountId?: string;
    // ログインを確かめるテスト(E2E テスト)は、パスワードを渡す。
    password?: string;
  } = {},
): Promise<Producer> {
  const staff = await createStaff(db);
  const member = await createMember(db, { password: options.password });
  const sql = openTestDatabase();
  try {
    const [invitation] = await sql<{ id: string }[]>`
      insert into public.producer_invitations (email, invited_by_admin_id, accepted_at)
      values (null, ${staff.adminId}, now())
      returning id
    `;
    const [producer] = await sql<{ id: string }[]>`
      insert into public.producers (member_id, invitation_id, terms_agreed_at, stripe_account_id, removed_at, created_at)
      values (
        ${member.memberId},
        ${invitation.id},
        now(),
        ${options.stripeAccountId ?? null},
        ${options.removed ? new Date() : null},
        ${options.createdAt ?? new Date()}
      )
      returning id
    `;
    return {
      producerId: producer.id,
      memberId: member.memberId,
      authUserId: member.authUserId,
      email: member.email,
    };
  } finally {
    await sql.end();
  }
}

// 生産者の役割を外す。役割を外す操作(Issue #278)がまだないため、役割が外れた日時を、データベースに直接入れる。
// 役割が外れたときに、生産者のページの情報が削除されること(NFR-024)を確かめるためである。
export async function removeProducerRole(producerId: string): Promise<void> {
  const sql = openTestDatabase();
  try {
    await sql`
      update public.producers
      set removed_at = now()
      where id = ${producerId}
    `;
  } finally {
    await sql.end();
  }
}

// 生産者の Stripe のアカウントを作ろうとした日時を変える。5分の間をおいた作り直しを、待たずに確かめるためである(TST-025)。
export async function setStripeAccountAttemptedAt(
  producerId: string,
  attemptedAt: Date | null,
): Promise<void> {
  const sql = openTestDatabase();
  try {
    await sql`
      update public.producers
      set stripe_account_attempted_at = ${attemptedAt}
      where id = ${producerId}
    `;
  } finally {
    await sql.end();
  }
}

// 生産者の Stripe のアカウントを読み直した日時を変える。1日1回の突き合わせで選ぶ順を、待たずに確かめるためである(TST-025)。
export async function setStripeCheckedAt(
  producerId: string,
  checkedAt: Date | null,
): Promise<void> {
  const sql = openTestDatabase();
  try {
    await sql`
      update public.producers
      set stripe_checked_at = ${checkedAt}
      where id = ${producerId}
    `;
  } finally {
    await sql.end();
  }
}

// 生産者の Stripe のアカウントの状態の版の番号を上げる。ほかの処理が先に書いたこと(同じ時に届いた知らせ)を起こすためである。
export async function bumpStripeStateVersion(
  producerId: string,
): Promise<void> {
  const sql = openTestDatabase();
  try {
    await sql`
      update public.producers
      set stripe_state_version = stripe_state_version + 1
      where id = ${producerId}
    `;
  } finally {
    await sql.end();
  }
}

// 生産者の、最後に Stripe から読み直した状態を変える。Stripe が情報を求めている生産者の画面を、Stripe を呼ばずに確かめるためである。
// 期限は、求めがあるときだけ入れられる(producers_stripe_requirements_deadline_check)。
export async function setStripeAccountState(
  producerId: string,
  state: {
    requirementsDue: boolean;
    requirementsDeadline: Date | null;
    paymentsEnabled: boolean;
  },
): Promise<void> {
  const sql = openTestDatabase();
  try {
    await sql`
      update public.producers
      set stripe_requirements_due = ${state.requirementsDue},
          stripe_requirements_deadline = ${state.requirementsDeadline},
          stripe_payments_enabled = ${state.paymentsEnabled}
      where id = ${producerId}
    `;
  } finally {
    await sql.end();
  }
}

// Stripe が支払いの受け付けを止めた日時を変える。有効から無効に変わったあとの生産者を、Stripe を呼ばずに作るためである(Issue #484)。
// 止まった日時は、支払いの受け付けが無効のときだけ入れられる(producers_stripe_payments_stopped_at_check)。
export async function setStripePaymentsStoppedAt(
  producerId: string,
  stoppedAt: Date | null,
): Promise<void> {
  const sql = openTestDatabase();
  try {
    await sql`
      update public.producers
      set stripe_payments_stopped_at = ${stoppedAt}
      where id = ${producerId}
    `;
  } finally {
    await sql.end();
  }
}

// すべての生産者の、止まった日時を空にする。管理者のダッシュボードの件数(サイトに1つ)を、0件から確かめるためである。
// すべての記録を変えるため、ほかの E2E テストが終わってから動くテスト(*.serial.spec.ts)だけが使う(TST-023)。
export async function clearStripePaymentsStopped(): Promise<void> {
  const sql = openTestDatabase();
  try {
    await sql`
      update public.producers
      set stripe_payments_stopped_at = null
      where stripe_payments_stopped_at is not null
    `;
  } finally {
    await sql.end();
  }
}

// Stripe のアカウントの ID を、ほかの生産者から外す。ID は生産者の表で1つにしか付けられないため、
// 実在するテスト用のアカウント(STRIPE_TEST_CONNECTED_ACCOUNT_ID)を使う前に、手元で前に動かしたテストの記録から外す。
export async function releaseStripeAccountId(accountId: string): Promise<void> {
  const sql = openTestDatabase();
  try {
    await sql`
      update public.producers
      set stripe_account_id = null
      where stripe_account_id = ${accountId}
    `;
  } finally {
    await sql.end();
  }
}

// 生産者の公開の情報(producer_profiles)に、表記と発送元を入れる。管理者の画面に示されることを確かめるためである。
// 公開の情報の表は、どの立場からも直接は書けない(書き込みは、ログインした生産者の関数で行う)。テストのために権限を足さず、
// データベースに直接接続して入れる。
export async function setProducerLegalNotice(
  producerId: string,
  notice: {
    sellerName: string;
    postalCode: string;
    prefectureCode: number;
    addressLine: string;
    phone: string;
    shippingPrefectureCode: number;
  },
): Promise<void> {
  const sql = openTestDatabase();
  try {
    await sql`
      update public.producer_profiles
      set seller_type = 'individual',
          seller_name = ${notice.sellerName},
          postal_code = ${notice.postalCode},
          prefecture_code = ${notice.prefectureCode},
          address_line = ${notice.addressLine},
          phone = ${notice.phone},
          shipping_prefecture_code = ${notice.shippingPrefectureCode}
      where producer_id = ${producerId}
    `;
  } finally {
    await sql.end();
  }
}

// 生産者のページの情報を入れる。画面を通さずに、公開のページの表示を確かめるためである。
// 渡さない項目は、公開の条件(FR-294)がそろう値にする。カバー画像とプロフィール画像は、ファイルのない場所を入れる(画像そのものは、
// tests/e2e/producer-profile.spec.ts で、画面から送って確かめる)。
export async function setProducerPage(
  producerId: string,
  page: {
    displayName: string | null;
    introduction?: string | null;
    offerings?: string | null;
    hasCoverPhoto?: boolean;
    hasProfilePhoto?: boolean;
    // 森びとがページを公開しているか。渡さないときは、公開の5つの項目がそろっていれば、公開している(FR-334)。
    published?: boolean;
    shopAddress?: string;
    instagramUrl?: string;
  },
): Promise<void> {
  const {
    introduction = "テストの紹介です。",
    offerings = "テストの商品",
    hasCoverPhoto = true,
    hasProfilePhoto = true,
  } = page;
  const complete =
    page.displayName !== null &&
    introduction !== null &&
    offerings !== null &&
    hasCoverPhoto &&
    hasProfilePhoto;
  const published = page.published ?? complete;
  const sql = openTestDatabase();
  try {
    await sql`
      update public.producer_profiles
      set display_name = ${page.displayName}
      where producer_id = ${producerId}
    `;
    await sql`
      update public.producer_pages
      set introduction = ${introduction},
          offerings = ${offerings},
          cover_photo_path = ${hasCoverPhoto ? `${producerId}/${randomUUID()}.jpg` : null},
          profile_photo_path = ${hasProfilePhoto ? `${producerId}/${randomUUID()}.jpg` : null},
          shop_address = ${page.shopAddress ?? null},
          instagram_url = ${page.instagramUrl ?? null},
          published_at = ${published ? sql`now()` : null}
      where producer_id = ${producerId}
    `;
  } finally {
    await sql.end();
  }
}

// 生産者のページの紹介の記事を、渡した順に入れる(FR-291)。画面を通さずに、一覧と、公開のページの表示を確かめるためである。
// 画像は、ファイルのない場所を入れる(画像そのものは、tests/e2e/producer-articles.spec.ts で、画面から送って確かめる)。
// 入れた記事の id を、渡した順に返す。
export async function addProducerPageArticles(
  producerId: string,
  articles: { heading: string; body: string }[],
): Promise<string[]> {
  const sql = openTestDatabase();
  try {
    const ids: string[] = [];
    for (const [index, article] of articles.entries()) {
      const [row] = await sql<{ id: string }[]>`
        insert into public.producer_page_articles (producer_id, sort_order, photo_path, heading, body)
        values (${producerId}, ${index + 1}, ${`${producerId}/${randomUUID()}.jpg`}, ${article.heading}, ${article.body})
        returning id
      `;
      ids.push(row.id);
    }
    return ids;
  } finally {
    await sql.end();
  }
}

// 生産者のページの公開停止の記録(ENT-037)と、その通知(IF-111)を入れ、通知の id を返す。画面を通さずに、通知を送る処理を
// 確かめるためである。公開停止にする関数と解除する関数は、ログインを終えた管理者のセッションが要るため、ここでは、関数が書くのと
// 同じ行を、データベースに直接入れる。関数そのものは、pgTAP のテスト(supabase/tests/database/producer_page_hides.test.sql)で確かめる。
// 解除した記録のときは、解除した「公開停止にした」記録が要るため(表の決まり)、その記録と通知を、先に入れる。
// 管理者は、新しく作る。足りない項目と、森びとがページを公開していたか(pagePublished。渡さないときは、していなかった)は、解除した記録のときだけ渡す。
// openHidesAfter は、その操作のあとの、解除されていない公開停止の件数である(通知の文面を変える。Issue #492)。
// 渡さないときは、公開停止にした記録では 1(最初の公開停止)、解除した記録では 0(残りがない)。
export async function addProducerPageHideNotice(
  db: Db,
  producerId: string,
  record:
    | { action: "hidden"; reason: string; openHidesAfter?: number }
    | {
        action: "unhidden";
        reason: string;
        missingFields: string[];
        pagePublished?: boolean;
        openHidesAfter?: number;
      },
): Promise<string> {
  const staff = await createStaff(db);
  const notificationId = randomUUID();
  const sql = openTestDatabase();
  try {
    let hiddenRecordId: string | null = null;
    if (record.action === "unhidden") {
      const hiddenNotificationId = randomUUID();
      await sql`
        insert into public.sent_notifications (id, kind, recipient_producer_id)
        values (${hiddenNotificationId}, 'producer_page_hidden', ${producerId})
      `;
      const [hidden] = await sql<{ id: string }[]>`
        insert into public.producer_page_hide_records (
          producer_id, action, reason, changed_by_admin_id, notification_id, open_hides_after
        )
        values (
          ${producerId}, 'hidden', '解除する前の公開停止', ${staff.adminId}, ${hiddenNotificationId},
          ${(record.openHidesAfter ?? 0) + 1}
        )
        returning id
      `;
      hiddenRecordId = hidden.id;
    }
    await sql`
      insert into public.sent_notifications (id, kind, recipient_producer_id)
      values (${notificationId}, ${`producer_page_${record.action}`}, ${producerId})
    `;
    await sql`
      insert into public.producer_page_hide_records (
        producer_id, action, reason, changed_by_admin_id, missing_fields, page_published, notification_id,
        hidden_record_id, open_hides_after
      )
      values (
        ${producerId},
        ${record.action},
        ${record.reason},
        ${staff.adminId},
        ${record.action === "unhidden" ? record.missingFields : null}::text[],
        ${record.action === "unhidden" ? (record.pagePublished ?? false) : null},
        ${notificationId},
        ${hiddenRecordId},
        ${record.openHidesAfter ?? (record.action === "hidden" ? 1 : 0)}
      )
    `;
    return notificationId;
  } finally {
    await sql.end();
  }
}

// 森びとのページの、解除されていない公開停止に、修正の報告の日時を入れる(Issue #478)。報告は、森びとのログインの状態が
// 要るため、件数と一覧だけを確かめるテストでは、データベースに直接接続して入れる。
export async function reportPageHideFix(
  producerId: string,
  reportedAt: Date,
): Promise<void> {
  const sql = openTestDatabase();
  try {
    await sql`
      update public.producer_page_hide_records r
      set fix_reported_at = ${reportedAt}
      where r.producer_id = ${producerId} and r.action = 'hidden'
        and not exists (select 1 from public.producer_page_hide_records u where u.hidden_record_id = r.id)
    `;
  } finally {
    await sql.end();
  }
}

// 出店の申し込みを、すべて消す(Issue #434)。管理者のダッシュボードの件数(サイトに1つ)を、0件から確かめるためである。
// すべての記録を消すため、ほかの E2E テストが終わってから動くテスト(*.serial.spec.ts)だけが使う(TST-023)。
export async function clearShopApplications(): Promise<void> {
  const sql = openTestDatabase();
  try {
    await sql`delete from public.producer_applications`;
  } finally {
    await sql.end();
  }
}
