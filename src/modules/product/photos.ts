import type { SupabaseClient } from "@supabase/supabase-js";

import {
  createPhotoUpload,
  deleteUnusedPhotos,
  type PhotoUpload,
  publicPhotoUrl,
} from "@/lib/photo-storage";
import type { Database } from "@/lib/supabase/database.types";

import { PRODUCT_PHOTO_BUCKET } from "./photo-limits";
import type { ProductOwner } from "./products";

// 商品の写真のファイル(FR-328〜FR-331、SYS-025)。写真そのものは、Supabase のファイルの保存に置き、商品の表は場所だけを持つ。
// ファイルの扱いは、森びとが載せる写真に共通の処理(src/lib/photo-storage.ts)を使う。

type Db = SupabaseClient<Database>;

// 写真を1枚送るための URL を出す。置き場所の行ごとの決まり(product_photos_insert_own)が、自分の id の下だけを通す。
export function createProductPhotoUpload(
  deps: { createUserClient: (accessToken: string) => Pick<Db, "storage"> },
  owner: ProductOwner,
): Promise<PhotoUpload> {
  return createPhotoUpload(deps, PRODUCT_PHOTO_BUCKET, owner);
}

export function productPhotoUrl(supabaseUrl: string, path: string): string {
  return publicPhotoUrl(supabaseUrl, PRODUCT_PHOTO_BUCKET, path);
}

// どの商品にも使われておらず、置いてから1日を過ぎた写真を消す(OPS-043)。
export function deleteUnusedProductPhotos(deps: {
  db: Pick<Db, "rpc" | "storage">;
}): Promise<{ deleted: number; failed: number }> {
  return deleteUnusedPhotos(
    {
      storage: deps.db.storage,
      listUnused: async (limit) => {
        const { data, error } = await deps.db.rpc(
          "product_list_unused_photos",
          { p_limit: limit },
        );
        if (error) {
          throw error;
        }
        return data;
      },
    },
    PRODUCT_PHOTO_BUCKET,
  );
}

// 1回に置き換える数と、1回の処理で繰り返す回数の上限(OPS-031)。残りは、次の回の処理が置き換える。
export const HIDDEN_PHOTOS_BATCH_SIZE = 50;
export const HIDDEN_PHOTOS_MAX_BATCHES = 4;

// 置き換えた結果。replaced: 置き換えを終えた写真の数。failed: 途中で終わった写真の数(次の回に、やり直す)。
export type ReplaceHiddenPhotosResult = { replaced: number; failed: number };

// 管理者が公開停止にした商品の写真を、前の URL で読めなくする(FR-178、TRN-048、OPS-051)。
// 写真のファイルは公開の置き場所にあり、商品を公開停止にしても、共有された URL からは読めたままになる。そのため、
// 写真を新しい名前のファイルにコピーし、商品が指す場所を書き換えてから、前のファイルを消す。
// コピー、書き換え、削除の順にするのは、途中で失敗しても、森びとの写真を失わないためである。
// - コピーのあとで止まる: 新しいファイルは、どこからも指されないため、1日1回の処理が消す(OPS-043)。次の回に、やり直す。
// - 書き換えのあとで止まる: 前のファイルは、どこからも指されないため、1日1回の処理が消す(OPS-043)。
// コピーした商品は、もとの商品と同じファイルを使う。前のファイルを、公開停止でないほかの商品が使っているときは、消さない
// (書き換えの関数が replaced_in_use を返す)。その商品の表示を変えないためである。
// 対象は、データベースの関数(product_list_hidden_photos)が、公開停止にした日時より前に置かれた写真から選ぶ。
// productId を渡すと、その商品の写真だけを置き換える(公開停止にした直後に呼ぶ)。渡さないときは、すべての商品の残りを置き換える
// (5分ごとの処理が呼ぶ)。同じ処理が重なって動いても、書き換えの関数が、前の場所を指す写真がないときに断るため、二重には書き換えない(OPS-032)。
export async function replaceHiddenProductPhotos(
  deps: { db: Pick<Db, "rpc" | "storage">; newId: () => string },
  productId?: string,
): Promise<ReplaceHiddenPhotosResult> {
  const bucket = deps.db.storage.from(PRODUCT_PHOTO_BUCKET);
  let replaced = 0;
  let failed = 0;
  for (let batch = 0; batch < HIDDEN_PHOTOS_MAX_BATCHES; batch += 1) {
    const { data: photos, error } = await deps.db.rpc(
      "product_list_hidden_photos",
      {
        p_limit: HIDDEN_PHOTOS_BATCH_SIZE,
        ...(productId === undefined ? {} : { p_product_id: productId }),
      },
    );
    if (error) {
      throw error;
    }
    let progressed = 0;
    for (const photo of photos) {
      const newPath = `${photo.producer_id}/${deps.newId()}.jpg`;
      const copied = await bucket.copy(photo.path, newPath);
      if (copied.error) {
        console.error(
          `公開停止の商品の写真 ${photo.path} をコピーできなかった`,
          copied.error,
        );
        failed += 1;
        continue;
      }
      const { data: outcome, error: replaceError } = await deps.db.rpc(
        "product_replace_hidden_photo",
        {
          p_product_id: photo.product_id,
          p_old_path: photo.path,
          p_new_path: newPath,
        },
      );
      if (
        replaceError ||
        (outcome !== "replaced" && outcome !== "replaced_in_use")
      ) {
        // 書き換えなかったときは、コピーしたファイルを消す。消せなくても、1日1回の処理が消す(OPS-043)。
        await bucket.remove([newPath]);
        // 公開停止が解除された、森びとが写真を差し替えた、ほかの処理が先に書き換えたときは、置き換える必要がなくなっている。
        if (
          replaceError ||
          (outcome !== "not_hidden" && outcome !== "not_used")
        ) {
          console.error(
            `公開停止の商品の写真 ${photo.path} の場所を書き換えられなかった: ${replaceError ? replaceError.message : outcome}`,
          );
          failed += 1;
        }
        continue;
      }
      if (outcome === "replaced") {
        const removed = await bucket.remove([photo.path]);
        if (removed.error || removed.data.length === 0) {
          // 前のファイルは、もう指されていないため、1日1回の処理が消す(OPS-043)。それまでは、前の URL で読める。
          console.error(
            `公開停止の商品の前の写真 ${photo.path} を消せなかった`,
            removed.error,
          );
          failed += 1;
          continue;
        }
      }
      replaced += 1;
      progressed += 1;
    }
    // 進まなかった回のあとは、同じ写真を選び続けるため、止める。上限より少ない回は、残りがない。
    if (progressed === 0 || photos.length < HIDDEN_PHOTOS_BATCH_SIZE) {
      break;
    }
  }
  return { replaced, failed };
}
