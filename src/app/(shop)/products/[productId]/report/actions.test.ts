import { beforeEach, describe, expect, it, vi } from "vitest";

// 商品の報告の入口(Issue #465)の分岐を確かめる。報告の書き込みは、モジュールのテスト
// (src/modules/product/product-report.test.ts)と、pgTAP のテストで確かめる。

const mocks = vi.hoisted(() => ({
  isHumanRequest: vi.fn(),
  requireLoggedInMember: vi.fn(),
  sendAfterResponse: vi.fn(),
  sendProductReport: vi.fn(),
  redirect: vi.fn((path: string) => {
    throw new Error(`redirect:${path}`);
  }),
}));

vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/bot-check", () => ({ isHumanRequest: mocks.isHumanRequest }));
vi.mock("@/lib/current-member", () => ({
  requireLoggedInMember: mocks.requireLoggedInMember,
}));
vi.mock("@/lib/login-flow", () => ({
  sendAfterResponse: mocks.sendAfterResponse,
}));
vi.mock("@/modules/product", () => ({
  sendProductReport: mocks.sendProductReport,
}));

import { submitProductReport } from "./actions";

const PRODUCT_ID = "50000000-0000-4000-8000-000000000001";
const path = `/products/${PRODUCT_ID}/report`;

function submit() {
  const formData = new FormData();
  formData.set("productId", PRODUCT_ID);
  formData.set("kind", "safety");
  formData.set("body", "内容");
  return submitProductReport({ status: "idle" }, formData);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.isHumanRequest.mockResolvedValue(true);
  mocks.requireLoggedInMember.mockResolvedValue({
    memberId: "member-1",
    accessToken: "access-1",
  });
});

describe("submitProductReport", () => {
  it("人のブラウザからの送信と確かめられないときは、ログインも入力も見ずに断る(AUTH-042)", async () => {
    mocks.isHumanRequest.mockResolvedValue(false);
    expect(await submit()).toEqual({ status: "rejected" });
    expect(mocks.requireLoggedInMember).not.toHaveBeenCalled();
    expect(mocks.sendProductReport).not.toHaveBeenCalled();
  });

  it("ログインしていない人は、ログインのあとに報告のページに戻る形で、ログインへ移す", async () => {
    mocks.requireLoggedInMember.mockRejectedValue(new Error("redirect:/login"));
    await expect(submit()).rejects.toThrow("redirect:/login");
    expect(mocks.requireLoggedInMember).toHaveBeenCalledWith(path);
    expect(mocks.sendProductReport).not.toHaveBeenCalled();
  });

  it("報告したときは、応答のあとに森びとへの通知を送り、受け付けたことを示すページへ移る", async () => {
    mocks.sendProductReport.mockResolvedValue({
      status: "reported",
      notificationIds: ["n1"],
    });
    await expect(submit()).rejects.toThrow(`redirect:${path}?result=reported`);
    expect(mocks.sendProductReport).toHaveBeenCalledWith(
      "access-1",
      PRODUCT_ID,
      { kind: "safety", body: "内容" },
    );
    expect(mocks.sendAfterResponse).toHaveBeenCalledWith(["n1"]);
  });

  it("入力の誤りと、報告できない理由は、画面に返す。通知は送らない", async () => {
    mocks.sendProductReport.mockResolvedValue({ status: "invalid" });
    expect(await submit()).toEqual({ status: "invalid" });
    mocks.sendProductReport.mockResolvedValue({ status: "too_many" });
    expect(await submit()).toEqual({ status: "refused", reason: "too_many" });
    expect(mocks.sendAfterResponse).not.toHaveBeenCalled();
  });

  it("確かめたあとにログアウトしていたときは、報告のページを開き直す", async () => {
    mocks.sendProductReport.mockResolvedValue({ status: "not_signed_in" });
    await expect(submit()).rejects.toThrow(`redirect:${path}`);
  });
});
