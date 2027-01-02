import { describe, expect, it } from "vitest";

import { shopClosureTexts } from "./shop-closure-text";

// 店の休み(FR-367、FR-368)を画面に示す文。2027年1月2日は土曜日である。
const TODAY = "2027-01-02";

describe("shopClosureTexts", () => {
  it("休みがないときは、定休日を null、臨時の休みを空にする", () => {
    expect(
      shopClosureTexts({ closedWeekdays: [], closedDates: [] }, TODAY),
    ).toEqual({ weekdays: null, temporary: [] });
  });

  it("定休日は、月曜日から日曜日の順に並べる", () => {
    expect(
      shopClosureTexts({ closedWeekdays: [0, 3, 1], closedDates: [] }, TODAY)
        .weekdays,
    ).toBe("月曜日、水曜日、日曜日");
  });

  it("続く日は1つにまとめ、離れた日は分ける。日の順が違っていても同じである", () => {
    expect(
      shopClosureTexts(
        {
          closedWeekdays: [],
          closedDates: ["2027-01-21", "2027-01-09", "2027-01-08", "2027-01-07"],
        },
        TODAY,
      ).temporary,
    ).toEqual(["1月7日(木)〜1月9日(土)", "1月21日(木)"]);
  });

  it("間が定休日だけのときは1つにまとめ、営業する日があるときは分ける", () => {
    const closedDates = ["2027-01-09", "2027-01-11"];
    expect(
      shopClosureTexts({ closedWeekdays: [0], closedDates }, TODAY).temporary,
    ).toEqual(["1月9日(土)〜1月11日(月)"]);
    expect(
      shopClosureTexts({ closedWeekdays: [3], closedDates }, TODAY).temporary,
    ).toEqual(["1月9日(土)", "1月11日(月)"]);
  });

  it("年をまたぐ休みは、来年の日付に年を付ける", () => {
    expect(
      shopClosureTexts(
        {
          closedWeekdays: [],
          closedDates: ["2027-12-31", "2028-01-01"],
        },
        TODAY,
      ).temporary,
    ).toEqual(["12月31日(金)〜2028年1月1日(土)"]);
  });
});
