import { beforeEach, describe, expect, it, vi } from "vitest";

// 出店の申し込みの入口(Issue #434)の分岐を確かめる。入力の検証と保存は、モジュールのテスト
// (src/modules/producer/applications.test.ts)と、pgTAP のテストで確かめる。

const mocks = vi.hoisted(() => ({
  isHumanRequest: vi.fn(),
  submitShopApplication: vi.fn(),
}));

vi.mock("@/lib/bot-check", () => ({ isHumanRequest: mocks.isHumanRequest }));
vi.mock("@/modules/producer", () => ({
  submitShopApplication: mocks.submitShopApplication,
}));

import { submitApplication } from "./actions";
import { initialShopApplicationFormState } from "./state";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.isHumanRequest.mockResolvedValue(true);
});

describe("submitApplication", () => {
  it("人のブラウザからの送信と確かめられないときは、入力を見ずに断り、保存しない(AUTH-042)", async () => {
    mocks.isHumanRequest.mockResolvedValue(false);
    expect(
      await submitApplication(initialShopApplicationFormState, new FormData()),
    ).toEqual({ status: "rejected" });
    expect(mocks.submitShopApplication).not.toHaveBeenCalled();
  });

  it.each(["accepted", "closed", "invalid"])(
    "4つの欄をモジュールに渡し、結果(%s)を返す",
    async (status) => {
      mocks.submitShopApplication.mockResolvedValue({ status });
      const formData = new FormData();
      formData.set("applicantName", "見本 花子");
      formData.set("shopName", "農作物の販売");
      formData.set("email", "hanako@example.com");
      formData.set("items", "とうもろこし");
      expect(
        await submitApplication(initialShopApplicationFormState, formData),
      ).toEqual({ status });
      expect(mocks.submitShopApplication).toHaveBeenCalledWith({
        applicantName: "見本 花子",
        shopName: "農作物の販売",
        email: "hanako@example.com",
        items: "とうもろこし",
      });
    },
  );

  it("届かなかった欄と、ファイルが送られた欄は、空として渡す", async () => {
    mocks.submitShopApplication.mockResolvedValue({ status: "invalid" });
    const formData = new FormData();
    formData.set("applicantName", new Blob(["x"]));
    await submitApplication(initialShopApplicationFormState, formData);
    expect(mocks.submitShopApplication).toHaveBeenCalledWith({
      applicantName: "",
      shopName: "",
      email: "",
      items: "",
    });
  });
});
