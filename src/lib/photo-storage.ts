import { randomUUID } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

// 森びとが載せる写真のファイルの扱い(SYS-025、OPS-043)。商品の写真と、森びとのページの画像で、同じ形で使う。
// どの置き場所に置き、どの写真が使われているかは、データを持つモジュールが決める(SYS-043)。
// 写真は、サーバーが出した、1つの写真だけを送れる URL で、ブラウザーから直接送る。Supabase の API キーは、ブラウザーに渡さない(AUTH-005)。

type Db = SupabaseClient<Database>;

// 送る URL と、データベースに保存する写真の場所。URL は、出してから2時間だけ使え、同じ場所には一度しか送れない
// (Supabase の公式ページ「createSignedUploadUrl」)。
export type PhotoUpload = { path: string; uploadUrl: string };

export type PhotoOwner = { accessToken: string; producerId: string };

// 写真を1枚送るための URL を出す。場所は、森びとの id の下の、推測できない名前にする。
// その人のログインの状態で出すため、ファイルの保存の行ごとの決まりが、自分の id の下だけを通す。
export async function createPhotoUpload(
  deps: { createUserClient: (accessToken: string) => Pick<Db, "storage"> },
  bucket: string,
  owner: PhotoOwner,
): Promise<PhotoUpload> {
  const path = `${owner.producerId}/${randomUUID()}.jpg`;
  const { data, error } = await deps
    .createUserClient(owner.accessToken)
    .storage.from(bucket)
    .createSignedUploadUrl(path);
  if (error) {
    throw error;
  }
  return { path, uploadUrl: data.signedUrl };
}

// 写真を見る URL。置き場所が公開のため、期限はない。画面では、Next.js の画像の部品で、大きさと形式を変えて出す(OPS-002)。
export function publicPhotoUrl(
  supabaseUrl: string,
  bucket: string,
  path: string,
): string {
  return new URL(
    `/storage/v1/object/public/${bucket}/${path}`,
    supabaseUrl,
  ).toString();
}

// 1回に消す数と、1回の処理で繰り返す回数の上限。残りは、次の日の処理が消す。
export const UNUSED_PHOTOS_BATCH_SIZE = 100;
export const UNUSED_PHOTOS_MAX_BATCHES = 20;

// 使われていない写真を消す(OPS-043)。listUnused は、使われておらず、置いてから1日を過ぎた写真の場所を、上限の数まで返す。
// 消せなかった写真が残ったときは failed に数え、そこで止める(同じ写真を何度も消そうとしないため)。
export async function deleteUnusedPhotos(
  deps: {
    storage: Db["storage"];
    listUnused: (limit: number) => Promise<string[]>;
  },
  bucket: string,
): Promise<{ deleted: number; failed: number }> {
  let deleted = 0;
  for (let batch = 0; batch < UNUSED_PHOTOS_MAX_BATCHES; batch += 1) {
    const paths = await deps.listUnused(UNUSED_PHOTOS_BATCH_SIZE);
    if (paths.length === 0) {
      break;
    }
    const removed = await deps.storage.from(bucket).remove(paths);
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
