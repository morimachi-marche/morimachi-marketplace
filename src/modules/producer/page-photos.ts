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
