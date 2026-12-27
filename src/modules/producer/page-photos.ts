import type { SupabaseClient } from "@supabase/supabase-js";

import {
  createPhotoUpload,
  deleteUnusedPhotos,
  type PhotoOwner,
  type PhotoUpload,
  publicPhotoUrl,
} from "@/lib/photo-storage";
import type { Database } from "@/lib/supabase/database.types";

// 生産者のページの画像のファイル(FR-289、FR-290、SYS-025)。画像そのものは、Supabase のファイルの保存に置き、
// ページの情報の表(producer_pages)は場所だけを持つ。置き場所は、商品の写真と分ける(OPS-043)。

type Db = SupabaseClient<Database>;

// データベースの決まり(storage.buckets の producer-photos)と同じ名前にする。
export const PRODUCER_PHOTO_BUCKET = "producer-photos";

// 画像を1枚送るための URL を出す。置き場所の行ごとの決まり(producer_photos_insert_own)が、自分の id の下だけを通す。
export function createProducerPhotoUpload(
  deps: { createUserClient: (accessToken: string) => Pick<Db, "storage"> },
  owner: PhotoOwner,
): Promise<PhotoUpload> {
  return createPhotoUpload(deps, PRODUCER_PHOTO_BUCKET, owner);
}

export function producerPhotoUrl(supabaseUrl: string, path: string): string {
  return publicPhotoUrl(supabaseUrl, PRODUCER_PHOTO_BUCKET, path);
}

// どの生産者のページにも使われておらず、置いてから1日を過ぎた画像を消す(OPS-043)。
export function deleteUnusedProducerPhotos(deps: {
  db: Pick<Db, "rpc" | "storage">;
}): Promise<{ deleted: number; failed: number }> {
  return deleteUnusedPhotos(
    {
      storage: deps.db.storage,
      listUnused: async (limit) => {
        const { data, error } = await deps.db.rpc(
          "producer_list_unused_photos",
          { p_limit: limit },
        );
        if (error) {
          throw error;
        }
        return data;
      },
    },
    PRODUCER_PHOTO_BUCKET,
  );
}

// 1回に置き換える数と、1回の処理で繰り返す回数の上限(OPS-031)。残りは、次の回の処理が置き換える。
export const HIDDEN_PHOTOS_BATCH_SIZE = 50;
export const HIDDEN_PHOTOS_MAX_BATCHES = 4;

// 置き換えた結果。replaced: 前のファイルを消し終えた画像の数。failed: 途中で終わった画像の数(次の回に、やり直す)。
export type ReplaceHiddenPhotosResult = { replaced: number; failed: number };

// 管理者が公開停止にしたページの画像を、前の URL で読めなくする(FR-301、TRN-065、OPS-051)。
// 画像のファイルは公開の置き場所にあり、ページを公開停止にしても、共有された URL からは読めたままになる。そのため、
// 画像を新しい名前のファイルにコピーし、ページと記事が指す場所を書き換えてから、前のファイルを消す。
// コピー、書き換え、削除の順にするのは、途中で失敗しても、生産者の画像を失わないためである。
// - コピーのあとで止まる: 新しいファイルは、どこからも指されないため、1日1回の処理が消す(OPS-043)。次の回に、やり直す。
// - 書き換えのあとで止まる: 前のファイルは、どこからも指されないため、1日1回の処理が消す(OPS-043)。
// 対象は、データベースの関数(producer_list_hidden_page_photos)が、公開停止にした日時より前に置かれた画像から選ぶ。
// producerId を渡すと、その生産者の画像だけを置き換える(公開停止にした直後に呼ぶ)。渡さないときは、すべての生産者の残りを置き換える
// (5分ごとの処理が呼ぶ)。同じ処理が重なって動いても、書き換えの関数が、前の場所を指す画像がないときに断るため、二重には書き換えない(OPS-032)。
export async function replaceHiddenPagePhotos(
  deps: { db: Pick<Db, "rpc" | "storage">; newId: () => string },
  producerId?: string,
): Promise<ReplaceHiddenPhotosResult> {
  const bucket = deps.db.storage.from(PRODUCER_PHOTO_BUCKET);
  let replaced = 0;
  let failed = 0;
  for (let batch = 0; batch < HIDDEN_PHOTOS_MAX_BATCHES; batch += 1) {
    const { data: photos, error } = await deps.db.rpc(
      "producer_list_hidden_page_photos",
      {
        p_limit: HIDDEN_PHOTOS_BATCH_SIZE,
        ...(producerId === undefined ? {} : { p_producer_id: producerId }),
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
          `公開停止のページの画像 ${photo.path} をコピーできなかった`,
          copied.error,
        );
        failed += 1;
        continue;
      }
      const { data: outcome, error: replaceError } = await deps.db.rpc(
        "producer_replace_hidden_page_photo",
        {
          p_producer_id: photo.producer_id,
          p_old_path: photo.path,
          p_new_path: newPath,
        },
      );
      if (replaceError || outcome !== "replaced") {
        // 書き換えなかったときは、コピーしたファイルを消す。消せなくても、1日1回の処理が消す(OPS-043)。
        await bucket.remove([newPath]);
        // 公開停止が解除された、生産者が画像を差し替えた、ほかの処理が先に書き換えたときは、置き換える必要がなくなっている。
        if (
          replaceError ||
          (outcome !== "not_hidden" && outcome !== "not_used")
        ) {
          console.error(
            `公開停止のページの画像 ${photo.path} の場所を書き換えられなかった: ${replaceError ? replaceError.message : outcome}`,
          );
          failed += 1;
        }
        continue;
      }
      const removed = await bucket.remove([photo.path]);
      if (removed.error || removed.data.length === 0) {
        // 前のファイルは、もう指されていないため、1日1回の処理が消す(OPS-043)。それまでは、前の URL で読める。
        console.error(
          `公開停止のページの前の画像 ${photo.path} を消せなかった`,
          removed.error,
        );
        failed += 1;
        continue;
      }
      replaced += 1;
      progressed += 1;
    }
    // 進まなかった回のあとは、同じ画像を選び続けるため、止める。上限より少ない回は、残りがない。
    if (progressed === 0 || photos.length < HIDDEN_PHOTOS_BATCH_SIZE) {
      break;
    }
  }
  return { replaced, failed };
}
