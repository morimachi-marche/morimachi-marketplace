import { beforeEach, describe, expect, it, vi } from "vitest";

// 出店の申し込みの一覧の入口(Issue #434)の分岐を確かめる。招待と記録の書き込みは、モジュールのテスト
// (src/modules/producer/applications.test.ts)と、pgTAP のテストで確かめる。

const mocks = vi.hoisted(() => ({
  adminAccessToken: vi.fn(),
  declineShopApplication: vi.fn(),
  inviteShopApplicant: vi.fn(),
  sendAfterResponse: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));
vi.mock("@/lib/login-flow", () => ({
  sendAfterResponse: mocks.sendAfterResponse,
}));
vi.mock("@/modules/account", () => ({ ADMIN_LOGIN_PATH: "/admin/login" }));
vi.mock("@/modules/producer", () => ({
  declineShopApplication: mocks.declineShopApplication,
  inviteShopApplicant: mocks.inviteShopApplicant,
}));
vi.mock("../../access-token", () => ({
  adminAccessToken: mocks.adminAccessToken,
}));

import { declineApplicant, inviteApplicant } from "./actions";
import { SHOP_APPLICATION_RESULTS } from "./state";

const LIST = "/admin/producers/applications";

function form(): FormData {
  const formData = new FormData();
  formData.set("applicationId", "application-1");
  return formData;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.adminAccessToken.mockResolvedValue("access-1");
});

describe("inviteApplicant", () => {
  it("招待を送ったときは、応答のあとにメールを送り、一覧に結果を示す(FR-001)", async () => {
    mocks.inviteShopApplicant.mockResolvedValue({
      status: "sent",
      notificationId: "notification-1",
    });
    await expect(inviteApplicant(form())).rejects.toThrow(
      `redirect:${LIST}?result=invited`,
    );
    expect(mocks.inviteShopApplicant).toHaveBeenCalledWith(
      "access-1",
      "application-1",
    );
    expect(mocks.sendAfterResponse).toHaveBeenCalledWith(["notification-1"]);
  });

  it.each(["admin_email", "already_producer", "already_handled", "not_found"])(
    "送らなかったとき(%s)は、メールを送らず、一覧に理由を示す",
    async (status) => {
      mocks.inviteShopApplicant.mockResolvedValue({ status });
      await expect(inviteApplicant(form())).rejects.toThrow(
        `redirect:${LIST}?result=${status}`,
      );
      expect(SHOP_APPLICATION_RESULTS).toHaveProperty(status);
      expect(mocks.sendAfterResponse).not.toHaveBeenCalled();
    },
  );
});

describe("declineApplicant", () => {
  it.each(["declined", "already_handled", "not_found"])(
    "結果(%s)を一覧に示し、メールは送らない",
    async (status) => {
      mocks.declineShopApplication.mockResolvedValue({ status });
      await expect(declineApplicant(form())).rejects.toThrow(
        `redirect:${LIST}?result=${status}`,
      );
      expect(mocks.declineShopApplication).toHaveBeenCalledWith(
        "access-1",
        "application-1",
      );
      expect(SHOP_APPLICATION_RESULTS).toHaveProperty(status);
      expect(mocks.sendAfterResponse).not.toHaveBeenCalled();
    },
  );
});

describe.each([
  ["inviteApplicant", inviteApplicant],
  ["declineApplicant", declineApplicant],
])("%s を開ける人", (_, action) => {
  it("ログインを終えた管理者でないときは、何もせずに、ログインへ移す(AUTH-030)", async () => {
    mocks.adminAccessToken.mockRejectedValue(
      new Error("redirect:/admin/login"),
    );
    await expect(action(form())).rejects.toThrow("redirect:/admin/login");
    expect(mocks.inviteShopApplicant).not.toHaveBeenCalled();
    expect(mocks.declineShopApplication).not.toHaveBeenCalled();
  });

  it("申し込みの id がないときと、ファイルが送られたときは、空の id として渡す", async () => {
    mocks.inviteShopApplicant.mockResolvedValue({ status: "not_found" });
    mocks.declineShopApplication.mockResolvedValue({ status: "not_found" });
    const withFile = new FormData();
    withFile.set("applicationId", new Blob(["x"]));
    for (const formData of [new FormData(), withFile]) {
      await expect(action(formData)).rejects.toThrow("result=not_found");
    }
    const calls = [
      ...mocks.inviteShopApplicant.mock.calls,
      ...mocks.declineShopApplication.mock.calls,
    ];
    expect(calls).toEqual([
      ["access-1", ""],
      ["access-1", ""],
    ]);
  });

  it("確かめたあとにログアウトしたときは、管理者の入口へ移す", async () => {
    mocks.inviteShopApplicant.mockResolvedValue({ status: "not_signed_in" });
    mocks.declineShopApplication.mockResolvedValue({ status: "not_signed_in" });
    await expect(action(form())).rejects.toThrow("redirect:/admin/login");
  });
});
