import { randomUUID } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

import { PRODUCT_PHOTO_BUCKET } from "./photo-limits";
import type { ProductOwner } from "./products";

// 商品の写真のファイル(FR-328〜FR-331、SYS-025)。写真そのものは、Supabase のファイルの保存に置き、商品の表は場所だけを持つ。
// 写真は、サーバーが出した、1つの写真だけを送れる URL で、ブラウザーから直接送る。Supabase の API キーは、ブラウザーに渡さない(AUTH-005)。

type Db = SupabaseClient<Database>;

// 送る URL と、商品に保存する写真の場所。URL は、出してから2時間だけ使え、同じ場所には一度しか送れない
// (Supabase の公式ページ「createSignedUploadUrl」)。
export type ProductPhotoUpload = { path: string; uploadUrl: string };

// 写真を1枚送るための URL を出す。場所は、森びとの id の下の、推測できない名前にする。
// その人のログインの状態で出すため、ファイルの保存の行ごとの決まり(product_photos_insert_own)が、自分の id の下だけを通す。
export async function createProductPhotoUpload(
  deps: { createUserClient: (accessToken: string) => Pick<Db, "storage"> },
  owner: ProductOwner,
): Promise<ProductPhotoUpload> {
  const path = `${owner.producerId}/${randomUUID()}.jpg`;
  const { data, error } = await deps
    .createUserClient(owner.accessToken)
    .storage.from(PRODUCT_PHOTO_BUCKET)
    .createSignedUploadUrl(path);
  if (error) {
    throw error;
  }
  return { path, uploadUrl: data.signedUrl };
}

// 写真を見る URL。置き場所が公開のため、期限はない。画面では、Next.js の画像の部品で、大きさと形式を変えて出す(OPS-002)。
export function productPhotoUrl(supabaseUrl: string, path: string): string {
  return new URL(
    `/storage/v1/object/public/${PRODUCT_PHOTO_BUCKET}/${path}`,
    supabaseUrl,
  ).toString();
}

// 1回に消す数と、1回の処理で繰り返す回数の上限。残りは、次の日の処理が消す。
export const UNUSED_PHOTOS_BATCH_SIZE = 100;
export const UNUSED_PHOTOS_MAX_BATCHES = 20;

// どの商品にも使われておらず、置いてから1日を過ぎた写真を消す(OPS-043)。
// 消せなかった写真が残ったときは failed に数え、そこで止める(同じ写真を何度も消そうとしないため)。
export async function deleteUnusedProductPhotos(deps: {
  db: Pick<Db, "rpc" | "storage">;
}): Promise<{ deleted: number; failed: number }> {
  let deleted = 0;
  for (let batch = 0; batch < UNUSED_PHOTOS_MAX_BATCHES; batch += 1) {
    const listed = await deps.db.rpc("product_list_unused_photos", {
      p_limit: UNUSED_PHOTOS_BATCH_SIZE,
    });
    if (listed.error) {
      throw listed.error;
    }
    const paths = listed.data;
    if (paths.length === 0) {
      break;
    }
    const removed = await deps.db.storage
      .from(PRODUCT_PHOTO_BUCKET)
      .remove(paths);
    if (removed.error) {
      throw removed.error;
    }
    deleted += removed.data.length;
    if (removed.data.length < paths.length) {
      return { deleted, failed: paths.length - removed.data.length };
    }
    if (paths.length < UNUSED_PHOTOS_BATCH_SIZE) {
      break;
    }
  }
  return { deleted, failed: 0 };
}
