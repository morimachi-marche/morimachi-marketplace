import { describe, expect, it } from "vitest";

import { readSearchKeyword } from "./search-keyword";

describe("readSearchKeyword", () => {
  it("1つの言葉は、そのまま返す", () => {
    expect(readSearchKeyword("りんご")).toEqual({
      kind: "ok",
      keyword: "りんご",
    });
  });

  it("前後の空白を除き、続いた空白、全角の空白、タブ、改行を、半角の空白1つにする", () => {
    expect(readSearchKeyword("  りんご　 ジュース\t森町\n")).toEqual({
      kind: "ok",
      keyword: "りんご ジュース 森町",
    });
  });

  it("値がない、空、空白だけ、値が2つ以上あるときは、言葉がないと返す", () => {
    for (const value of [undefined, "", "   ", "　", ["りんご", "みかん"]]) {
      expect(readSearchKeyword(value)).toEqual({ kind: "empty" });
    }
  });

  it("空白を1つにしたあとで50文字までの言葉は、受け付ける", () => {
    const keyword = `${"あ".repeat(24)} ${"い".repeat(25)}`;
    expect(
      readSearchKeyword(`  ${"あ".repeat(24)}　　${"い".repeat(25)}  `),
    ).toEqual({ kind: "ok", keyword });
    expect(Array.from(keyword)).toHaveLength(50);
  });

  it("51文字の言葉は、長すぎると返す", () => {
    expect(readSearchKeyword("あ".repeat(51))).toEqual({ kind: "tooLong" });
    expect(readSearchKeyword(`${"あ".repeat(25)} ${"い".repeat(25)}`)).toEqual({
      kind: "tooLong",
    });
  });

  it("文字数は、符号位置で数える(絵文字を、2文字と数えない)", () => {
    expect(readSearchKeyword("🍎".repeat(50))).toEqual({
      kind: "ok",
      keyword: "🍎".repeat(50),
    });
    expect(readSearchKeyword("🍎".repeat(51))).toEqual({ kind: "tooLong" });
  });

  it("5つの言葉は受け付け、6つの言葉は、多すぎると返す", () => {
    expect(readSearchKeyword("a b c d e")).toEqual({
      kind: "ok",
      keyword: "a b c d e",
    });
    expect(readSearchKeyword("a b c d e f")).toEqual({ kind: "tooManyTerms" });
  });
});
