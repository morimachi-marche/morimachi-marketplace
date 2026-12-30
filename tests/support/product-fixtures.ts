import { randomUUID } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

import { createStaff } from "./account-fixtures";
import { openTestDatabase } from "./supabase";

// 商品のテストの記録を作る道具。記録は、テストごとに、コードで作る(基本設計書の TST-023)。
// 商品の書き込みは、森びとのログインの状態で呼ぶ関数で行う。一覧の画面のテストで、状態の違う商品をまとめて用意するため、
// データベースに直接接続して作る。公開した商品と、森びとが非公開にした商品(状態の値は archived)は、出品の条件(products_published_check)を満たす値で作る。
// 非公開の商品は、渡さないときは、販売を止めた状態で作る(salesStopped で変えられる)。
export async function createProduct(
  producerId: string,
  options: {
    name: string;
    status: "draft" | "published" | "archived";
    // 説明。渡さないときは「テストの商品です。」。検索(説明にある言葉)を確かめるときに渡す。
    description?: string;
    stock?: number;
    salesStopped?: boolean;
    unitLabel?: string;
    createdAt?: Date;
    // 公開した日時。渡さないときは、今。購入者に見せる一覧の並び(公開した日時の新しい順)を確かめるときに渡す。
    publishedAt?: Date;
    // 販売を止めた商品に添える、森びとの一言(FR-326)。
    salesStopNote?: string;
    // 受け渡しの方法と送料の決め方。渡さないときは、送料無料の発送する商品。
    // flat: 全国一律 800円。regional: 地域別(60サイズ、通常の宅急便)。pickup: 店で受け取る(キャンセル料 20%)。
    delivery?: "free" | "flat" | "regional" | "pickup";
    // 1回の注文で買える数量の上限(FR-025)。渡さないときは 5。null は、上限なし(在庫の数まで買える)。
    maxQuantity?: number | null;
    // まとめて買うと送料無料になる数(FR-346)。全国一律と地域別の商品で渡す。
    freeShippingMinQuantity?: number;
    // 渡さないときは、公開した商品と非公開の商品に、ファイルのない写真の場所を1つ入れる(出品の条件を満たすため)。
    photoPaths?: string[];
    // 管理者が公開停止にした日時(FR-177)。渡すと、管理者が公開停止にした商品になる(公開停止の記録は作らない)。
    hiddenAt?: Date;
    // 管理者が確認済みの商品として作るか(Issue #466)。渡さないときは、公開した商品と非公開の商品を、確認済みで作る
    // (管理者のダッシュボードの「まだ確認していない商品」の件数は、サイトに1つのため、ほかのテストの商品を数に入れない)。
    // false を渡すと、新しく公開した、まだ確認していない商品になる。管理者が1人もいないときは、確認済みにしない。
    adminChecked?: boolean;
  },
): Promise<string> {
  const published = options.status !== "draft";
  const delivery = options.delivery ?? "free";
  const pickup = delivery === "pickup";
  const sql = openTestDatabase();
  try {
    const [product] = await sql<{ id: string }[]>`
      insert into public.products (
        producer_id, status, name, description, price, stock, unit_label, tax_rate, max_quantity,
        fulfillment_method, shipping_fee_type, flat_shipping_fee, regional_size, regional_cool, delivery_days,
        accepts_delivery_date, preparation_days, pickup_place, cancellation_fee_percent, accepts_buyer_returns,
        license_confirmed_at, published_at, sales_stopped, sales_stop_note, created_at, photo_paths,
        free_shipping_min_quantity, hidden_at
      )
      values (
        ${producerId},
        ${options.status},
        ${options.name},
        ${published ? (options.description ?? "テストの商品です。") : (options.description ?? null)},
        ${published ? 1000 : null},
        ${published ? (options.stock ?? 5) : (options.stock ?? null)},
        ${options.unitLabel ?? "個"},
        ${published ? "reduced" : null},
        ${published ? (options.maxQuantity === undefined ? 5 : options.maxQuantity) : null},
        ${published ? (pickup ? "pickup" : "shipping") : null},
        ${published && !pickup ? delivery : null},
        ${published && delivery === "flat" ? 800 : null},
        ${published && delivery === "regional" ? 60 : null},
        ${published && delivery === "regional" ? false : null},
        ${published && !pickup ? 3 : null},
        ${published && pickup},
        ${published && pickup ? 1 : null},
        ${published && pickup ? "森町森1-1 テストの店" : null},
        ${published && pickup ? 20 : null},
        ${published ? false : null},
        ${published ? new Date() : null},
        ${published ? (options.publishedAt ?? new Date()) : null},
        ${options.salesStopped ?? options.status === "archived"},
        ${options.salesStopNote ?? null},
        ${options.createdAt ?? new Date()},
        ${options.photoPaths ?? (published ? [`${producerId}/${randomUUID()}.jpg`] : [])},
        ${published ? (options.freeShippingMinQuantity ?? null) : null},
        ${options.hiddenAt ?? null}
      )
      returning id
    `;
    if (published && options.adminChecked !== false) {
      await sql`
        insert into public.product_admin_checks (product_id, checked_by_admin_id)
        select ${product.id}, id from public.admins order by created_at, id limit 1
      `;
    }
    return product.id;
  } finally {
    await sql.end();
  }
}

// 商品の公開停止の記録(ENT-012)と、その通知(IF-082)を作る。公開停止にする操作は、管理者のログインの状態が要るため、
// 記録だけが要るテスト(通知の文面、森びとの画面の表示)では、データベースに直接接続して作る。
// action が hidden のときは、商品の公開停止にした日時も入れる。返す値は、通知の id。
// action が unhidden のときは、解除した「公開停止にした」記録が要るため(表の決まり)、その記録と通知を、先に入れる。
// openHidesAfter は、その操作のあとの、解除されていない公開停止の件数である(通知の文面を変える。Issue #492)。
// 渡さないときは、公開停止にした記録では 1(最初の公開停止)、解除した記録では 0(残りがない)。
export async function addProductHideNotice(
  db: SupabaseClient<Database>,
  product: { productId: string; producerId: string; name: string },
  record:
    | { action: "hidden"; reason: string; openHidesAfter?: number }
    | {
        action: "unhidden";
        reason: string;
        restoredStatus: "published" | "archived";
        restoredSalesStopped: boolean;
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
        values (${hiddenNotificationId}, 'product_hidden', ${product.producerId})
      `;
      const [hidden] = await sql<{ id: string }[]>`
        insert into public.product_hide_records (
          product_id, producer_id, action, reason, product_name, changed_by_admin_id, notification_id,
          open_hides_after
        )
        values (
          ${product.productId}, ${product.producerId}, 'hidden', '解除する前の公開停止', ${product.name},
          ${staff.adminId}, ${hiddenNotificationId}, ${(record.openHidesAfter ?? 0) + 1}
        )
        returning id
      `;
      hiddenRecordId = hidden.id;
    }
    await sql`
      insert into public.sent_notifications (id, kind, recipient_producer_id)
      values (${notificationId}, ${`product_${record.action}`}, ${product.producerId})
    `;
    await sql`
      insert into public.product_hide_records (
        product_id, producer_id, action, reason, product_name, changed_by_admin_id,
        restored_status, restored_sales_stopped, notification_id, hidden_record_id, open_hides_after
      )
      values (
        ${product.productId},
        ${product.producerId},
        ${record.action},
        ${record.reason},
        ${product.name},
        ${staff.adminId},
        ${record.action === "unhidden" ? record.restoredStatus : null},
        ${record.action === "unhidden" ? record.restoredSalesStopped : null},
        ${notificationId},
        ${hiddenRecordId},
        ${record.openHidesAfter ?? (record.action === "hidden" ? 1 : 0)}
      )
    `;
    if (record.action === "hidden") {
      await sql`update public.products set hidden_at = now() where id = ${product.productId}`;
    }
    return notificationId;
  } finally {
    await sql.end();
  }
}

// まだ確認していない商品を、すべて確認済みにし、終えていない気づいた点を、すべて終える(Issue #466)。
// 管理者のダッシュボードの件数(サイトに1つ)を、0件から確かめるためである。
// すべての記録を変えるため、ほかの E2E テストが終わってから動くテスト(*.serial.spec.ts)だけが使う(TST-023)。
export async function clearProductChecks(adminId: string): Promise<void> {
  const sql = openTestDatabase();
  try {
    await sql`
      insert into public.product_admin_checks (product_id, checked_by_admin_id)
      select p.id, ${adminId} from public.products p
      where not exists (select 1 from public.product_admin_checks c where c.product_id = p.id)
    `;
    await sql`
      update public.product_admin_notes
      set closed_at = now(), closed_by_admin_id = ${adminId}
      where closed_at is null
    `;
  } finally {
    await sql.end();
  }
}

// 公開停止の修正の報告(商品と、森びとのページ)を、すべて、答えたもの(空)にする(Issue #478)。
// 管理者のダッシュボードの件数(サイトに1つ)を、0件から確かめるためである。
// すべての記録を変えるため、ほかの E2E テストが終わってから動くテスト(*.serial.spec.ts)だけが使う(TST-023)。
export async function clearHideFixReports(): Promise<void> {
  const sql = openTestDatabase();
  try {
    await sql`update public.product_hide_records set fix_reported_at = null where fix_reported_at is not null`;
    await sql`update public.producer_page_hide_records set fix_reported_at = null where fix_reported_at is not null`;
  } finally {
    await sql.end();
  }
}

// 商品の、解除されていない公開停止に、修正の報告の日時を入れる(Issue #478)。報告は、森びとのログインの状態が要るため、
// 件数と一覧だけを確かめるテストでは、データベースに直接接続して入れる。
export async function reportProductHideFix(
  productId: string,
  reportedAt: Date,
): Promise<void> {
  const sql = openTestDatabase();
  try {
    await sql`
      update public.product_hide_records r
      set fix_reported_at = ${reportedAt}
      where r.product_id = ${productId} and r.action = 'hidden'
        and not exists (select 1 from public.product_hide_records u where u.hidden_record_id = r.id)
    `;
  } finally {
    await sql.end();
  }
}

// 管理者が伝えた、気づいた点の記録と、その通知を作る(Issue #466)。伝える操作は、管理者のログインの状態が要るため、
// 記録だけが要るテスト(通知の文面)では、データベースに直接接続して作る。返す値は、通知の id。
export async function addProductAdminNote(
  db: SupabaseClient<Database>,
  product: { productId: string; producerId: string; name: string },
  body: string,
): Promise<string> {
  const staff = await createStaff(db);
  const notificationId = randomUUID();
  const sql = openTestDatabase();
  try {
    await sql`
      insert into public.sent_notifications (id, kind, recipient_producer_id)
      values (${notificationId}, 'product_admin_note', ${product.producerId})
    `;
    await sql`
      insert into public.product_admin_notes (
        product_id, producer_id, body, product_name, sent_by_admin_id, notification_id
      )
      values (
        ${product.productId}, ${product.producerId}, ${body}, ${product.name}, ${staff.adminId}, ${notificationId}
      )
    `;
    return notificationId;
  } finally {
    await sql.end();
  }
}

// 商品の報告の記録と、その通知を作る(Issue #465)。報告は、会員のログインの状態が要るため、記録だけが要るテスト
// (通知の文面、期限を過ぎた報告の一覧)では、データベースに直接接続して作る。reportedAt で、答える期限が決まる。
export async function addProductReport(report: {
  productId: string;
  producerId: string;
  // 報告したときの商品の名前。
  name: string;
  reporterMemberId: string;
  kind: "display" | "safety" | "other";
  body: string;
  reportedAt: Date;
}): Promise<{ reportId: string; notificationId: string }> {
  const notificationId = randomUUID();
  const sql = openTestDatabase();
  try {
    await sql`
      insert into public.sent_notifications (id, kind, recipient_producer_id)
      values (${notificationId}, 'product_report', ${report.producerId})
    `;
    const [row] = await sql<{ id: string }[]>`
      insert into public.product_reports (
        product_id, producer_id, reporter_member_id, kind, body, product_name, notification_id, reported_at
      )
      values (
        ${report.productId}, ${report.producerId}, ${report.reporterMemberId}, ${report.kind}, ${report.body},
        ${report.name}, ${notificationId}, ${report.reportedAt}
      )
      returning id
    `;
    return { reportId: row.id, notificationId };
  } finally {
    await sql.end();
  }
}

// 対応済みでない商品の報告を、すべて対応済みにする(Issue #465)。
// 管理者のダッシュボードの件数(サイトに1つ)を、0件から確かめるためである。
// すべての記録を変えるため、ほかの E2E テストが終わってから動くテスト(*.serial.spec.ts)だけが使う(TST-023)。
export async function clearProductReports(adminId: string): Promise<void> {
  const sql = openTestDatabase();
  try {
    await sql`
      update public.product_reports
      set closed_at = now(), closed_by_admin_id = ${adminId}
      where closed_at is null
    `;
  } finally {
    await sql.end();
  }
}
