import { randomUUID } from "node:crypto";

import { openTestDatabase } from "./supabase";

// 商品のテストの記録を作る道具。記録は、テストごとに、コードで作る(基本設計書の TST-023)。
// 商品の書き込みは、森びとのログインの状態で呼ぶ関数で行う。一覧の画面のテストで、状態の違う商品をまとめて用意するため、
// データベースに直接接続して作る。公開した商品と保管中の商品は、出品の条件(products_published_check)を満たす値で作る。
// 保管中の商品は、販売を止めた状態で作る(products_archived_sales_stopped_check)。
export async function createProduct(
  producerId: string,
  options: {
    name: string;
    status: "draft" | "published" | "archived";
    stock?: number;
    salesStopped?: boolean;
    unitLabel?: string;
    createdAt?: Date;
    // 公開した日時。渡さないときは、今。購入者に見せる一覧の並び(公開した日時の新しい順)を確かめるときに渡す。
    publishedAt?: Date;
    // 販売を止めた商品に添える、森びとの一言(FR-326)。
    salesStopNote?: string;
    // 渡さないときは、公開した商品と保管中の商品に、ファイルのない写真の場所を1つ入れる(出品の条件を満たすため)。
    photoPaths?: string[];
  },
): Promise<string> {
  const published = options.status !== "draft";
  const sql = openTestDatabase();
  try {
    const [product] = await sql<{ id: string }[]>`
      insert into public.products (
        producer_id, status, name, description, price, stock, unit_label, tax_rate, max_quantity,
        fulfillment_method, shipping_fee_type, delivery_days, accepts_buyer_returns,
        license_confirmed_at, published_at, sales_stopped, sales_stop_note, created_at, photo_paths
      )
      values (
        ${producerId},
        ${options.status},
        ${options.name},
        ${published ? "テストの商品です。" : null},
        ${published ? 1000 : null},
        ${published ? (options.stock ?? 5) : (options.stock ?? null)},
        ${options.unitLabel ?? "個"},
        ${published ? "reduced" : null},
        ${published ? 5 : null},
        ${published ? "shipping" : null},
        ${published ? "free" : null},
        ${published ? 3 : null},
        ${published ? false : null},
        ${published ? new Date() : null},
        ${published ? (options.publishedAt ?? new Date()) : null},
        ${options.salesStopped ?? options.status === "archived"},
        ${options.salesStopNote ?? null},
        ${options.createdAt ?? new Date()},
        ${options.photoPaths ?? (published ? [`${producerId}/${randomUUID()}.jpg`] : [])}
      )
      returning id
    `;
    return product.id;
  } finally {
    await sql.end();
  }
}
