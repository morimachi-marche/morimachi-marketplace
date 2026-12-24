import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

// 森びとの一覧の読み取り(Issue #440。FR-296)。ログインしていない人の立場で読む(AUTH-040)。
// 返るのは、ページを公開している森びとだけである(FR-294)。準備中のページ、管理者が非公開にしたページ(FR-301)、
// 役割が外れた森びと(FR-163)は、データベースの関数が返さない。ログインしている人にも、同じものを見せる。

type Db = SupabaseClient<Database>;

export type PublicProducerListDeps = {
  createPublicClient: () => Db;
};

// 森びとのカードに示す項目。
export type PublicProducerSummary = {
  producerId: string;
  displayName: string;
  // 売っているもの(FR-332)。
  offerings: string;
  // 紹介文の冒頭(改行を空白にした、120文字まで)。
  introductionHead: string;
  profilePhotoPath: string;
};

export type PublicProducersPage = {
  producers: PublicProducerSummary[];
  // 公開している森びとの全体の人数(ページ送りに使う)。
  total: number;
};

// 森びとの一覧の1ページの人数。
export const PUBLIC_PRODUCERS_PAGE_SIZE = 24;
// 1回に読める人数の上限(データベースの関数と同じ)。
export const PUBLIC_PRODUCERS_LIMIT_MAX = 100;

// ページを公開している森びとを、日替わりの順に読む。順は、データベースの関数が決める(日本時間の同じ日の間は、同じ順)。
export async function listPublicProducers(
  deps: PublicProducerListDeps,
  query: { limit: number; offset?: number },
): Promise<PublicProducersPage> {
  const offset = query.offset ?? 0;
  if (
    !Number.isSafeInteger(query.limit) ||
    query.limit < 1 ||
    query.limit > PUBLIC_PRODUCERS_LIMIT_MAX
  ) {
    throw new Error(`読む件数が正しくありません: ${query.limit}`);
  }
  if (!Number.isSafeInteger(offset) || offset < 0) {
    throw new Error(`読み飛ばす件数が正しくありません: ${offset}`);
  }
  const db = deps.createPublicClient();
  const read = (limit: number, from: number) =>
    db.rpc("producer_list_public", { p_limit: limit, p_offset: from });
  const { data, error } = await read(query.limit, offset);
  if (error) {
    throw error;
  }
  if (data.length === 0 && offset > 0) {
    // 読み飛ばす件数が全体に届くと、行がなく、全体の人数も返らない。最初の1件を読み直して、全体の人数を得る(画面が、最後のページを開き直す)。
    const first = await read(1, 0);
    if (first.error) {
      throw first.error;
    }
    return { producers: [], total: first.data[0]?.total_count ?? 0 };
  }
  return {
    producers: data.map((row) => ({
      producerId: row.producer_id,
      displayName: row.display_name,
      offerings: row.offerings,
      introductionHead: row.introduction_head,
      profilePhotoPath: row.profile_photo_path,
    })),
    total: data[0]?.total_count ?? 0,
  };
}
