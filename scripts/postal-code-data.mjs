// 日本郵便の「住所の郵便番号(1レコード1行、UTF-8形式)」(data/utf_ken_all.zip)を、郵便番号から住所を入れる形に直す(Issue #505)。
// ファイルの読み書きは build-postal-codes.mjs で行い、ここには、値を直す処理だけを置く。

import { inflateRawSync } from "node:zlib";

// 列の並びは、日本郵便の公式ページ「郵便番号データ(1レコード1行、UTF-8形式)の説明」のとおり。
const COLUMN_COUNT = 15;
const COLUMN = { areaCode: 0, postalCode: 2, prefecture: 6, city: 7, town: 8 };

/** @typedef {[prefectureCode: number, city: string, town: string]} PostalAddress */
/** @typedef {{ prefectureCode: number, city: string, town: string }} PostalRow */

// zip の中の、最初のファイルの中身を返す。zip のライブラリを足さないため、必要な所だけを読む。
/** @param {Buffer} zip */
export function readFirstZipEntry(zip) {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) {
    throw new Error("zip のファイルではありません");
  }
  const central = zip.readUInt32LE(end + 16);
  const method = zip.readUInt16LE(central + 10);
  const compressedSize = zip.readUInt32LE(central + 20);
  const local = zip.readUInt32LE(central + 42);
  const start =
    local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
  const body = zip.subarray(start, start + compressedSize);
  if (method === 0) {
    return body;
  }
  if (method === 8) {
    return inflateRawSync(body);
  }
  throw new Error(`zip の圧縮の形式 ${method} は読めません`);
}

// 1行を、列の値に分ける。値の中のカンマは、二重引用符で囲まれている。
/** @param {string} line */
export function parseCsvLine(line) {
  return [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(
    ([, quoted, plain]) =>
      quoted === undefined ? plain : quoted.replaceAll('""', '"'),
  );
}

// 町域名を、住所の欄に入れる町名に直す。町名と言えないものは、空にする。
// 全角の記号と数字は、見分けやすいよう、文字の番号で書く(\uFF08 は全角のかっこ、\uFF10 から \uFF19 は全角の数字、
// \u301C と \uFF5E は波線)。
/** @param {string} raw */
export function townName(raw) {
  // かっこの中は、町名ではなく、番地の範囲やビルの階などの説明である。
  const town = raw.replace(/[(\uFF08].*$/, "");
  if (
    town === "以下に掲載がない場合" ||
    /の次に.*がくる場合$/.test(town) ||
    // 「一円」だけの町名は、実際にある(滋賀県犬上郡多賀町一円)。
    /.一円$/.test(town)
  ) {
    return "";
  }
  // 岩手県などの「○○第1地割〜第2地割」は、地割の前までを町名にする。
  const beforeChiwari = town.replace(/第?[0-9\uFF10-\uFF19]+地割.*$/, "");
  // 範囲や並びが残るものは、1つの町名ではない。
  return /[、\u301C\uFF5E~]/.test(beforeChiwari) ? "" : beforeChiwari;
}

// 1つしかない値なら、それを返す。違う値が混ざるときは、null を返す。
/**
 * @template {keyof PostalRow} K
 * @param {PostalRow[]} rows
 * @param {K} key
 */
function common(rows, key) {
  const first = rows[0][key];
  return rows.every((row) => row[key] === first) ? first : null;
}

// 同じ郵便番号の行を、共通する所までにまとめる。[都道府県の番号, 市区町村, 町名] で、決まらない所は 0 か空にする。
// 間違った住所を入れないため、上の段が決まらないときは、下の段も入れない。
/**
 * @param {PostalRow[]} rows
 * @returns {PostalAddress}
 */
export function commonAddress(rows) {
  const prefectureCode = common(rows, "prefectureCode");
  if (prefectureCode === null) {
    return [0, "", ""];
  }
  const city = common(rows, "city");
  if (city === null) {
    return [prefectureCode, "", ""];
  }
  return [prefectureCode, city, common(rows, "town") ?? ""];
}

// CSV の全体を、頭3桁 → 郵便番号 → 住所 の形に直す。形が説明と違う行があれば、止める。
/** @param {string} csv */
export function buildPostalCodes(csv) {
  /** @type {Map<string, PostalRow[]>} */
  const rowsByCode = new Map();
  csv.split(/\r?\n/).forEach((line, index) => {
    if (line === "") {
      return;
    }
    const cells = parseCsvLine(line);
    const areaCode = cells[COLUMN.areaCode];
    const postalCode = cells[COLUMN.postalCode];
    const prefectureCode = Number(areaCode?.slice(0, 2));
    if (
      cells.length !== COLUMN_COUNT ||
      !/^[0-9]{5}$/.test(areaCode) ||
      !/^[0-9]{7}$/.test(postalCode) ||
      prefectureCode < 1 ||
      prefectureCode > 47 ||
      cells[COLUMN.city] === ""
    ) {
      throw new Error(`${index + 1}行目の形が、日本郵便の説明と違います`);
    }
    const rows = rowsByCode.get(postalCode) ?? [];
    rows.push({
      prefectureCode,
      city: cells[COLUMN.city],
      town: townName(cells[COLUMN.town]),
    });
    rowsByCode.set(postalCode, rows);
  });

  /** @type {Map<string, Record<string, PostalAddress>>} */
  const byPrefix = new Map();
  for (const postalCode of [...rowsByCode.keys()].sort()) {
    const prefix = postalCode.slice(0, 3);
    const addresses = byPrefix.get(prefix) ?? {};
    addresses[postalCode] = commonAddress(rowsByCode.get(postalCode));
    byPrefix.set(prefix, addresses);
  }
  return byPrefix;
}
