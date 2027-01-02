import { addDays, formatDate, todayInJapan, weekdayOf } from "@/lib/japan-date";
import type { ShopClosures } from "@/modules/producer";

// 店の休み(Issue #509)を、画面に示す文にする。森びとのページ、店で受け取る商品の商品ページ、森びとの情報の画面で使う。

// 曜日を画面に並べる順(月曜日から)。value は、曜日の番号(0: 日曜日〜6: 土曜日)。
const WEEKDAYS = [
  { value: 1, label: "月曜日" },
  { value: 2, label: "火曜日" },
  { value: 3, label: "水曜日" },
  { value: 4, label: "木曜日" },
  { value: 5, label: "金曜日" },
  { value: 6, label: "土曜日" },
  { value: 0, label: "日曜日" },
] as const;

export type ShopClosureTexts = {
  // 定休日(例: 水曜日、日曜日)。ないときは null。
  weekdays: string | null;
  // これからの臨時の休み。続く日は、1つにまとめる(例: 1月9日(土)〜1月11日(月))。
  temporary: string[];
};

export function shopClosureTexts(
  closures: ShopClosures,
  today: string = todayInJapan(),
): ShopClosureTexts {
  const weekdays = WEEKDAYS.filter(({ value }) =>
    closures.closedWeekdays.includes(value),
  );
  return {
    weekdays: weekdays.map(({ label }) => label).join("、") || null,
    temporary: closedPeriods(closures).map(([start, end]) =>
      start === end
        ? formatDate(start, today)
        : `${formatDate(start, today)}〜${formatDate(end, today)}`,
    ),
  };
}

// 臨時の休みの日を、続く日ごとにまとめる。間が定休日だけのときも、店は続けて休みのため、1つにまとめる。
function closedPeriods({
  closedWeekdays,
  closedDates,
}: ShopClosures): [start: string, end: string][] {
  const periods: [string, string][] = [];
  for (const date of [...closedDates].sort()) {
    const last = periods.at(-1);
    let next = last && addDays(last[1], 1);
    while (next && next < date && closedWeekdays.includes(weekdayOf(next))) {
      next = addDays(next, 1);
    }
    if (last && next === date) {
      last[1] = date;
    } else {
      periods.push([date, date]);
    }
  }
  return periods;
}
