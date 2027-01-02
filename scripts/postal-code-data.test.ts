import { readFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";

import { describe, expect, it } from "vitest";

import {
  buildPostalCodes,
  commonAddress,
  parseCsvLine,
  readFirstZipEntry,
  townName,
} from "./postal-code-data.mjs";

// 郵便番号のデータを、住所の欄に入れる形に直す処理のテスト(Issue #505)。
// 全角の記号と数字は、文字の番号から作る(見分けやすくするため)。
const wide = (text: string) =>
  text.replace(/[!-~]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0));

function row(code: string, area: string, city: string, town: string) {
  const quoted = ["437  ", code, "ケン", "シ", "マチ", "県", city, town]
    .map((value) => `"${value}"`)
    .join(",");
  return `${area},${quoted},0,0,0,0,0,0`;
}

describe("townName", () => {
  it.each([
    ["一宮", "一宮"],
    ["以下に掲載がない場合", ""],
    ["森町の次に番地がくる場合", ""],
    [`小菅村の次に${wide("664")}番地以降がくる場合`, ""],
    ["利島村一円", ""],
    // 「一円」という町名は、実際にある
    ["一円", "一円"],
    [`大通西${wide("(1")}丁目${wide(")")}`, "大通西"],
    [`種市第${wide("15")}地割\uFF5E第${wide("21")}地割`, "種市"],
    [`葛巻${wide("40")}地割${wide("(")}その他${wide(")")}`, "葛巻"],
    ["甲町、乙町", ""],
    ["甲町\u301C乙町", ""],
  ])("「%s」を「%s」にする", (raw, expected) => {
    expect(townName(raw)).toBe(expected);
  });
});

describe("commonAddress", () => {
  const base = { prefectureCode: 22, city: "周智郡森町", town: "一宮" };

  it("1行だけのときは、町名まで入れる", () => {
    expect(commonAddress([base])).toEqual([22, "周智郡森町", "一宮"]);
  });

  it("同じ町名の行が重なるときは、町名まで入れる", () => {
    expect(commonAddress([base, { ...base }])).toEqual([
      22,
      "周智郡森町",
      "一宮",
    ]);
  });

  it("町名が違うときは、市区町村までにする", () => {
    expect(commonAddress([base, { ...base, town: "飯田" }])).toEqual([
      22,
      "周智郡森町",
      "",
    ]);
  });

  it("市区町村が違うときは、町名が同じでも、都道府県までにする", () => {
    expect(commonAddress([base, { ...base, city: "袋井市" }])).toEqual([
      22,
      "",
      "",
    ]);
  });

  it("都道府県が違うときは、何も入れない", () => {
    expect(commonAddress([base, { ...base, prefectureCode: 23 }])).toEqual([
      0,
      "",
      "",
    ]);
  });
});

describe("parseCsvLine", () => {
  it("二重引用符の中のカンマでは分けず、空の値も1列にする", () => {
    expect(parseCsvLine('1,"a,b","",2')).toEqual(["1", "a,b", "", "2"]);
  });
});

describe("buildPostalCodes", () => {
  it("頭3桁ごとに分け、同じ郵便番号の行をまとめる", () => {
    const result = buildPostalCodes(
      [
        row("4370226", "22461", "周智郡森町", "一宮"),
        row("0600000", "01101", "札幌市中央区", "以下に掲載がない場合"),
        row("4370226", "22461", "周智郡森町", "飯田"),
        "",
      ].join("\r\n"),
    );
    expect(Object.fromEntries(result)).toEqual({
      "060": { "0600000": [1, "札幌市中央区", ""] },
      "437": { "4370226": [22, "周智郡森町", ""] },
    });
  });

  it.each([
    ["列が足りない", "22461,4370226"],
    ["郵便番号が7桁でない", row("437022", "22461", "周智郡森町", "一宮")],
    ["都道府県の番号がない", row("4370226", "48461", "周智郡森町", "一宮")],
    ["市区町村が空", row("4370226", "22461", "", "一宮")],
  ])("%s行があれば、止める", (_, line) => {
    expect(() => buildPostalCodes(line)).toThrow("1行目の形");
  });
});

describe("readFirstZipEntry", () => {
  it("zip でないファイルは、止める", () => {
    expect(() => readFirstZipEntry(Buffer.from("<html></html>"))).toThrow(
      "zip のファイルではありません",
    );
  });

  it("圧縮した中身を、元に戻す", () => {
    const body = deflateRawSync(Buffer.from("郵便番号"));
    const local = Buffer.alloc(31);
    local.writeUInt16LE(1, 26);
    const central = Buffer.alloc(46);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(body.length, 20);
    const end = Buffer.alloc(22);
    end.write("PK\u0005\u0006", "latin1");
    end.writeUInt32LE(local.length + body.length, 16);
    expect(
      readFirstZipEntry(Buffer.concat([local, body, central, end])).toString(),
    ).toBe("郵便番号");
  });
});

// 実際のデータ(data/utf_ken_all.zip)で確かめる。更新したデータの形が変わったときに、ここで気づけるようにする。
describe("日本郵便のデータ", () => {
  const byPrefix = buildPostalCodes(
    readFirstZipEntry(
      readFileSync(new URL("../data/utf_ken_all.zip", import.meta.url)),
    ).toString("utf8"),
  );
  const addresses = [...byPrefix.values()].flatMap((part) =>
    Object.values(part),
  );

  it("47の都道府県が、すべてある", () => {
    const codes = new Set(addresses.map(([code]) => code).filter(Boolean));
    expect(codes.size).toBe(47);
  });

  it("437-0226 は、静岡県周智郡森町一宮である", () => {
    expect(byPrefix.get("437")?.["4370226"]).toEqual([
      22,
      "周智郡森町",
      "一宮",
    ]);
  });

  it("町名に、説明の文、かっこ、範囲が残らない", () => {
    const left = addresses
      .map(([, , town]) => town)
      .filter((town) =>
        /[()\uFF08\uFF09、\u301C\uFF5E]|場合|地割|.一円$/.test(town),
      );
    expect(left).toEqual([]);
  });
});
