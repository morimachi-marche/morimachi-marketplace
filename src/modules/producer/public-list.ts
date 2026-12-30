import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

// 森びとの一覧の読み取り(Issue #440。FR-296)。ログインしていない人の立場で読む(AUTH-040)。
// 返るのは、ページを公開している森びとだけである(FR-294)。準備中のページ、管理者が公開停止にしたページ(FR-301)、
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
  const offset = checkRange(query.limit, query.offset);
  const db = deps.createPublicClient();
  return readProducersPage(
    (limit, from) =>
      db.rpc("producer_list_public", { p_limit: limit, p_offset: from }),
    query.limit,
    offset,
  );
}

// ページを公開している森びとを、森びとの役割が付いた日時の新しい順に読む(SCR-076。Issue #434)。
// 並ぶ人の条件とカードの項目は、森びとの一覧と同じで、違うのは、並ぶ順だけである。
export async function listNewestPublicProducers(
  deps: PublicProducerListDeps,
  limit: number,
): Promise<PublicProducerSummary[]> {
  checkRange(limit);
  const { data, error } = await deps
    .createPublicClient()
    .rpc("producer_list_public_newest", { p_limit: limit });
  if (error) {
    throw error;
  }
  return data.map(toSummary);
}

// 森びとを、検索の言葉で探す(SCR-064。FR-297)。探す対象は、森びとの一覧に出ている森びとで、言葉のすべてが、表示名、売っているもの、
// 紹介文、紹介の記事の見出しと本文の、どれかに含まれる森びとを返す。並ぶ順は、森びとの一覧と同じ、日替わりの順である。
// keyword は、src/lib/search-keyword.ts の readSearchKeyword で整えたものを渡す。
// データベースの関数が受け付けない言葉(空、50文字を超える、6つ以上の言葉)には、森びとがいないと返る。
export async function searchPublicProducers(
  deps: PublicProducerListDeps,
  query: { keyword: string; limit: number; offset?: number },
): Promise<PublicProducersPage> {
  const offset = checkRange(query.limit, query.offset);
  const db = deps.createPublicClient();
  return readProducersPage(
    (limit, from) =>
      db.rpc("producer_search_public", {
        p_keyword: query.keyword,
        p_limit: limit,
        p_offset: from,
      }),
    query.limit,
    offset,
  );
}

// 読む件数と読み飛ばす件数を確かめ、読み飛ばす件数を返す。
function checkRange(limit: number, offset = 0): number {
  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > PUBLIC_PRODUCERS_LIMIT_MAX
  ) {
    throw new Error(`読む件数が正しくありません: ${limit}`);
  }
  if (!Number.isSafeInteger(offset) || offset < 0) {
    throw new Error(`読み飛ばす件数が正しくありません: ${offset}`);
  }
  return offset;
}

type PublicProducerRow =
  Database["public"]["Functions"]["producer_list_public"]["Returns"][number];

// 一覧の関数と検索の関数の結果(同じ形の行)を、カードの項目と全体の人数にする。
async function readProducersPage(
  read: (
    limit: number,
    from: number,
  ) => PromiseLike<{ data: PublicProducerRow[] | null; error: unknown }>,
  limit: number,
  offset: number,
): Promise<PublicProducersPage> {
  const { data, error } = await read(limit, offset);
  if (error || data === null) {
    throw error ?? new Error("森びとを読めませんでした");
  }
  if (data.length === 0 && offset > 0) {
    // 読み飛ばす件数が全体に届くと、行がなく、全体の人数も返らない。最初の1件を読み直して、全体の人数を得る(画面が、最後のページを開き直す)。
    const first = await read(1, 0);
    if (first.error || first.data === null) {
      throw first.error ?? new Error("森びとを読めませんでした");
    }
    return { producers: [], total: first.data[0]?.total_count ?? 0 };
  }
  return {
    producers: data.map(toSummary),
    total: data[0]?.total_count ?? 0,
  };
}

function toSummary(
  row: Omit<PublicProducerRow, "total_count">,
): PublicProducerSummary {
  return {
    producerId: row.producer_id,
    displayName: row.display_name,
    offerings: row.offerings,
    introductionHead: row.introduction_head,
    profilePhotoPath: row.profile_photo_path,
  };
}
