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
    // 渡さないときは、公開した商品と保管中の商品に、ファイルのない写真の場所を1つ入れる(出品の条件を満たすため)。
    photoPaths?: string[];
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
        free_shipping_min_quantity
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
        ${published ? (options.freeShippingMinQuantity ?? null) : null}
      )
      returning id
    `;
    return product.id;
  } finally {
    await sql.end();
  }
}
