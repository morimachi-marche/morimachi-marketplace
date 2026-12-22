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
