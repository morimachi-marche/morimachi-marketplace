// 管理者の画面に示す日時(日本時間)。
const dateTimeFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  dateStyle: "medium",
  timeStyle: "short",
});

export function formatAdminDateTime(value: string): string {
  return dateTimeFormat.format(new Date(value));
}
