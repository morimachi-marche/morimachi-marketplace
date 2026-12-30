import { describe, expect, it } from "vitest";

import type { ShownHideReason } from "./hidden-notice";
import { isFixReported } from "./state";

const hide = (fixReportedAt: string | null): ShownHideReason => ({
  recordId: crypto.randomUUID(),
  reason: "理由",
  hiddenAt: "2026-12-29T00:00:00Z",
  fixReportedAt,
  unresolvedNote: null,
});
const reportedAt = "2026-12-29T01:00:00Z";

describe("isFixReported", () => {
  it("すべての公開停止について報告が済んでいるときだけ、true を返す", () => {
    expect(isFixReported([hide(reportedAt)])).toBe(true);
    expect(isFixReported([hide(reportedAt), hide(reportedAt)])).toBe(true);
  });

  it("まだ報告していない公開停止が1件でもあれば、false を返す(追加されたときと、修正が済んでいないと伝えられたとき)", () => {
    expect(isFixReported([hide(null)])).toBe(false);
    expect(isFixReported([hide(reportedAt), hide(null)])).toBe(false);
  });

  it("公開停止の記録を読めなかったとき(空)は、false を返す", () => {
    expect(isFixReported([])).toBe(false);
  });
});
