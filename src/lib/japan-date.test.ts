import { describe, expect, it } from "vitest";

import {
  addDays,
  formatDate,
  isDate,
  oneYearLater,
  todayInJapan,
  weekdayOf,
} from "./japan-date";

describe("todayInJapan", () => {
  it("日本の時刻で日付を返す(UTC の15時は、日本の翌日の0時)", () => {
    expect(todayInJapan(new Date("2026-12-11T14:59:59Z"))).toBe("2026-12-11");
    expect(todayInJapan(new Date("2026-12-11T15:00:00Z"))).toBe("2026-12-12");
  });
});

describe("isDate", () => {
  it("実際にある日付だけを受け付ける", () => {
    expect(isDate("2028-02-29")).toBe(true);
    for (const value of [
      "",
      "2027-02-29",
      "2027-13-01",
      "2027-1-1",
      "2027-01-01T00:00:00Z",
    ]) {
      expect(isDate(value)).toBe(false);
    }
  });
});

describe("oneYearLater", () => {
  it("1年後の同じ日を返し、2月29日の1年後は、2月28日にする", () => {
    expect(oneYearLater("2027-01-02")).toBe("2028-01-02");
    expect(oneYearLater("2028-02-29")).toBe("2029-02-28");
  });
});

describe("addDays と weekdayOf", () => {
  it("月と年をまたいで、日を足し、引く", () => {
    expect(addDays("2027-12-31", 1)).toBe("2028-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("曜日の番号は、日曜日が 0、土曜日が 6 である", () => {
    expect(weekdayOf("2027-01-02")).toBe(6);
    expect(weekdayOf("2027-01-03")).toBe(0);
  });
});

describe("formatDate", () => {
  it("曜日を付け、今年でない日付には年を付ける", () => {
    expect(formatDate("2027-01-03", "2027-01-02")).toBe("1月3日(日)");
    expect(formatDate("2028-01-01", "2027-01-02")).toBe("2028年1月1日(土)");
  });
});
