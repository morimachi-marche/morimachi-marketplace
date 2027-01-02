// 日付だけを扱う値。YYYY-MM-DD の文字で持つ。文字の順と日付の順は同じである。

// 日本の今日の日付(YYYY-MM-DD)。
export function todayInJapan(now: Date = new Date()): string {
  // sv-SE の日付の形は、YYYY-MM-DD である。
  return now.toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" });
}

// 実際にある日付の、YYYY-MM-DD の形か。
export function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

// 1年後の同じ日。うるう年の2月29日の1年後は、2月28日にする(PostgreSQL の interval '1 year' と同じ)。
export function oneYearLater(date: string): string {
  const next = `${String(Number(date.slice(0, 4)) + 1).padStart(4, "0")}${date.slice(4)}`;
  return isDate(next) ? next : `${next.slice(0, 8)}28`;
}

// 日を足した日付。days に負の数を渡すと、前の日付になる。
export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

// 曜日の番号(0: 日曜日〜6: 土曜日)。
export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

export const WEEKDAY_MARKS = [
  "日",
  "月",
  "火",
  "水",
  "木",
  "金",
  "土",
] as const;

// 画面に示す日付(例: 1月3日(日))。今年でない日付には、年を付ける。
export function formatDate(date: string, today: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const text = `${month}月${day}日(${WEEKDAY_MARKS[weekdayOf(date)]})`;
  return date.slice(0, 4) === today.slice(0, 4) ? text : `${year}年${text}`;
}
