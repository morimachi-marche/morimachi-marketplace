import { describe, expect, it } from "vitest";

import { normalizePageLink, type PageLinkField } from "./page-links";

// SNS とウェブサイトのリンクの確かめ(FR-292、FR-293)。直したあとの形は、データベースの決まり(producer_pages の check)と同じである
// (supabase/tests/database/producer_pages.test.sql で、データベースの側を確かめる)。

const accepted: [PageLinkField, string, string][] = [
  ["instagram", "mori.machi_1", "https://www.instagram.com/mori.machi_1/"],
  ["instagram", " @morimachi ", "https://www.instagram.com/morimachi/"],
  ["instagram", "＠ｍｏｒｉｍａｃｈｉ", "https://www.instagram.com/morimachi/"],
  [
    "instagram",
    "https://www.instagram.com/morimachi/?igsh=abc&utm_source=qr",
    "https://www.instagram.com/morimachi/",
  ],
  [
    "instagram",
    "instagram.com/morimachi",
    "https://www.instagram.com/morimachi/",
  ],
  ["x", "@mori_1", "https://x.com/mori_1"],
  ["x", "https://twitter.com/mori_1", "https://x.com/mori_1"],
  ["x", "https://mobile.twitter.com/mori_1?s=20", "https://x.com/mori_1"],
  ["line", "@123Abcde", "https://line.me/R/ti/p/%40123abcde"],
  [
    "line",
    "https://line.me/R/ti/p/%40mori-1",
    "https://line.me/R/ti/p/%40mori-1",
  ],
  [
    "line",
    "https://line.me/ti/p/@mori?from=page",
    "https://line.me/R/ti/p/%40mori",
  ],
  ["line", "https://lin.ee/AbC123", "https://lin.ee/AbC123"],
  [
    "line",
    "https://page.line.me/123abcde?openQrModal=true",
    "https://page.line.me/123abcde",
  ],
  [
    "facebook",
    "https://m.facebook.com/mori.machi/?fbclid=abc",
    "https://www.facebook.com/mori.machi/",
  ],
  [
    "facebook",
    "https://www.facebook.com/profile.php?id=100012345&ref=x",
    "https://www.facebook.com/profile.php?id=100012345",
  ],
  [
    "facebook",
    "https://www.facebook.com/people/森町/1000/",
    "https://www.facebook.com/people/%E6%A3%AE%E7%94%BA/1000/",
  ],
  ["website", "https://example.com", "https://example.com/"],
  [
    "website",
    "https://森町.example.com/店?a=b#c",
    "https://xn--32v65x.example.com/%E5%BA%97?a=b#c",
  ],
];

const rejected: [PageLinkField, string][] = [
  // https:// で始まらない URL と、スクリプト(FR-293)
  ["instagram", "http://www.instagram.com/morimachi/"],
  ["x", "http://x.com/mori"],
  ["line", "http://lin.ee/abc"],
  ["facebook", "http://www.facebook.com/mori"],
  ["website", "http://example.com/"],
  ["website", "javascript:alert(1)"],
  ["website", "javascript:alert(1)//https://example.com/"],
  ["website", "data:text/html,x"],
  ["website", "example.com"],
  ["instagram", "javascript:alert(1)"],
  // ほかのサイトの URL
  ["instagram", "https://example.com/morimachi"],
  ["instagram", "https://instagram.com.example.com/morimachi"],
  ["instagram", "https://notinstagram.com/morimachi"],
  ["instagram", "https://www.instagram.com@example.com/morimachi"],
  ["x", "https://example.com/mori"],
  ["line", "https://example.com/@mori"],
  ["facebook", "https://example.com/mori"],
  // プロフィールではない URL
  ["instagram", "https://www.instagram.com/"],
  ["instagram", "https://www.instagram.com/p/abc123/"],
  ["x", "https://x.com/mori/status/1"],
  ["facebook", "https://www.facebook.com/"],
  ["facebook", "https://www.facebook.com/profile.php"],
  ["facebook", "https://www.facebook.com/profile.php?id=abc"],
  // 個人の LINE
  ["line", "kojin-id"],
  ["line", "https://line.me/ti/p/~kojin-id"],
  ["line", "https://line.me/ti/p/AbCdEf123"],
  ["line", "https://line.me/R/msg/text/?hello"],
  // 使えない文字と長さ
  ["instagram", "森町コーヒー"],
  ["instagram", "a".repeat(31)],
  ["x", "a".repeat(16)],
  ["x", "mori-1"],
  ["line", "@"],
  ["facebook", "mori.machi"],
  ["website", "https://user:pass@example.com/"],
  ["website", "https://localhost/"],
  ["website", `https://example.com/${"a".repeat(481)}`],
];

describe("normalizePageLink", () => {
  it.each(accepted)("%s の「%s」は、%s に直す", (field, input, url) => {
    expect(normalizePageLink(field, input)).toBe(url);
  });

  it.each(accepted)(
    "%s の「%s」を直した URL は、もう一度送っても変わらない",
    (field, input, url) => {
      expect(normalizePageLink(field, url)).toBe(url);
    },
  );

  it.each(rejected)("%s の「%s」は、受け付けない", (field, input) => {
    expect(normalizePageLink(field, input)).toBeUndefined();
  });

  it("空のときは、null を返す", () => {
    expect(normalizePageLink("website", "  ")).toBeNull();
  });

  it("上限の長さちょうどは、受け付ける", () => {
    expect(normalizePageLink("instagram", "a".repeat(30))).toBeTypeOf("string");
    expect(normalizePageLink("x", "a".repeat(15))).toBeTypeOf("string");
    expect(
      normalizePageLink("website", `https://example.com/${"a".repeat(480)}`),
    ).toHaveLength(500);
  });
});
