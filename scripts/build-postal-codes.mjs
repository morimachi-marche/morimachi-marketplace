// 郵便番号から住所を入れるためのファイル(public/postal-codes/<頭3桁>.json)を作る(Issue #505)。
// 元のデータは、日本郵便の「住所の郵便番号(1レコード1行、UTF-8形式)」で、data/utf_ken_all.zip に置く。
// npm run dev と npm run build の前に、自動で動く。作ったファイルは、リポジトリに入れない。
// 元のデータの更新: npm run postal-codes:download で zip を取り直し、コミットする。
// 使い方: node scripts/build-postal-codes.mjs

import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

import { buildPostalCodes, readFirstZipEntry } from "./postal-code-data.mjs";

const SOURCE = new URL("../data/utf_ken_all.zip", import.meta.url);
const OUTPUT = new URL("../public/postal-codes/", import.meta.url);
// 全国のデータは約12万件ある。壊れたデータや一部だけのデータで、作らないようにする。
const MINIMUM_COUNT = 100_000;

const csv = readFirstZipEntry(readFileSync(SOURCE)).toString("utf8");
const byPrefix = buildPostalCodes(csv);
const count = [...byPrefix.values()].reduce(
  (sum, addresses) => sum + Object.keys(addresses).length,
  0,
);
if (count < MINIMUM_COUNT) {
  throw new Error(`郵便番号が ${count} 件しかありません`);
}

rmSync(OUTPUT, { recursive: true, force: true });
mkdirSync(OUTPUT, { recursive: true });
for (const [prefix, addresses] of byPrefix) {
  writeFileSync(new URL(`${prefix}.json`, OUTPUT), JSON.stringify(addresses));
}
console.log(`郵便番号 ${count} 件を、${byPrefix.size} 個のファイルにしました`);
