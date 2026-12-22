import { describe, expect, it } from "vitest";

import { normalizeNewlines } from "./newlines";

describe("normalizeNewlines", () => {
  it("CRLF と CR を LF にし、LF はそのままにする", () => {
    expect(normalizeNewlines("a\r\nb\rc\nd\r\n\r\ne")).toBe("a\nb\nc\nd\n\ne");
  });
});
