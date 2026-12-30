import { describe, expect, it } from "vitest";

import { EMAIL_MAX_LENGTH, isValidEmail, normalizeEmail } from "./email";

describe("normalizeEmail", () => {
  it("前後の空白を除き、小文字にそろえる", () => {
    expect(normalizeEmail("  User@Example.COM\n")).toBe("user@example.com");
  });
});

describe("isValidEmail", () => {
  it("@ と、@ のあとの . があるメールアドレスを、正しい形とする", () => {
    expect(isValidEmail("user@example.com")).toBe(true);
    expect(isValidEmail("a.b+c@mail.example.co.jp")).toBe(true);
  });

  it.each([
    "",
    "user",
    "user@example",
    "@example.com",
    "user@",
    "a b@example.com",
    "a@b@example.com",
    "user@example.com x",
  ])("形の違うメールアドレス(%j)は、正しくないとする", (email) => {
    expect(isValidEmail(email)).toBe(false);
  });

  it("254文字までを、正しい形とする", () => {
    const domain = "@example.com";
    const longest = "a".repeat(EMAIL_MAX_LENGTH - domain.length) + domain;
    expect(isValidEmail(longest)).toBe(true);
    expect(isValidEmail(`a${longest}`)).toBe(false);
  });
});
