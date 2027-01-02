import type { SupabaseClient } from "@supabase/supabase-js";

import { isDate, oneYearLater, todayInJapan } from "@/lib/japan-date";
import type { Database } from "@/lib/supabase/database.types";

import {
  isProducerId,
  type ProducerProfileDeps,
  type PublicProducerProfileDeps,
} from "./profile";

// 店の休み(Issue #509)。定休日(曜日)と、臨時の休み(日)。商品ごとではなく、森びとごとに1つで、
// 店で受け取る商品のすべてに効く。役割が外れていない森びとのものを、だれでも読める(店で受け取る商品は、森びとのページが準備中でも
// 公開できるため、ページの情報とは別に読む)。
// 入力の確かめは、ここと、データベースの関数の両方で行う(SYS-017)。今日は、日本の日付で数える。

type Db = SupabaseClient<Database>;

export type ShopClosures = {
  // 曜日の番号(0: 日曜日〜6: 土曜日)。
  closedWeekdays: number[];
  // 今日からあとの、臨時の休みの日(YYYY-MM-DD)。早い順。定休日に当たる日は入らない。
  closedDates: string[];
};

// 店の休みを、ログインしていない人の立場で読む(SCR-009、SCR-010)。役割が外れた森びとと、記録にない森びとでは、休みがないと返る。
// 森びとの画面とプレビューでも、同じものを読む(だれが読んでも同じため)。
export async function getShopClosures(
  deps: PublicProducerProfileDeps & { now: () => Date },
  producerId: string,
): Promise<ShopClosures> {
  if (!isProducerId(producerId)) {
    return { closedWeekdays: [], closedDates: [] };
  }
  const db: Db = deps.createPublicClient();
  const [profile, dates] = await Promise.all([
    db
      .from("producer_profiles")
      .select("closed_weekdays")
      .eq("producer_id", producerId)
      .maybeSingle(),
    db
      .from("producer_temporary_closed_dates")
      .select("closed_on")
      .eq("producer_id", producerId)
      .gte("closed_on", todayInJapan(deps.now()))
      .order("closed_on", { ascending: true }),
  ]);
  if (profile.error) {
    throw profile.error;
  }
  if (dates.error) {
    throw dates.error;
  }
  return {
    closedWeekdays: profile.data?.closed_weekdays ?? [],
    closedDates: dates.data.map((row) => row.closed_on),
  };
}

// 画面から送られた値。weekdays は曜日の番号の文字、dates は日付(YYYY-MM-DD)。
export type ShopClosuresInput = {
  weekdays: readonly string[];
  dates: readonly string[];
};

// 保存の結果。データベースの関数の返す値と同じである。
const SAVE_RESULTS = ["saved", "invalid", "not_producer"] as const;
export type SaveShopClosuresResult = (typeof SAVE_RESULTS)[number];

// 店の休みを、画面で選ばれているとおりに、まとめて保存する。どちらも、1つも選ばなくてよい。
// 過ぎた日と、定休日に当たる日は、データベースが、臨時の休みに入れない。
export async function saveShopClosures(
  deps: ProducerProfileDeps & { now: () => Date },
  accessToken: string,
  input: ShopClosuresInput,
): Promise<SaveShopClosuresResult> {
  const lastDay = oneYearLater(todayInJapan(deps.now()));
  if (
    !input.weekdays.every((value) => /^[0-6]$/.test(value)) ||
    !input.dates.every((value) => isDate(value) && value <= lastDay)
  ) {
    return "invalid";
  }
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("producer_save_shop_closures", {
      p_weekdays: input.weekdays.map(Number),
      p_dates: [...input.dates],
    });
  if (error) {
    throw error;
  }
  const result = SAVE_RESULTS.find((known) => known === data);
  if (!result) {
    throw new Error(`店の休みの保存の結果が正しくありません: ${data}`);
  }
  return result;
}
