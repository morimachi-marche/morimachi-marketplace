import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// 入口は、だれのリクエストかを確かめ、モジュールを呼ぶだけである(SYS-050)。モジュールの処理は、モジュールの単体テストで確かめる
// (src/modules/producer/stripe-account-state.serial.test.ts)。ここでは、モジュールを置き換え、秘密の値のない呼び出しを
// 受け付けないこと(TST-037)と、1日1回の処理(OPS-041)を呼び、記録した知らせを送ることを確かめる。

const producerMocks = vi.hoisted(() => ({
  checkProducerStripeAccounts: vi.fn(),
  deleteExpiredShopApplications: vi.fn(),
  deleteUnusedProducerPhotos: vi.fn(),
}));
const notificationMocks = vi.hoisted(() => ({
  sendNotification: vi.fn(),
}));

const productMocks = vi.hoisted(() => ({
  deleteUnusedProductPhotos: vi.fn(),
}));
const adminMocks = vi.hoisted(() => ({
  deleteUnusedHomeCarouselPhotos: vi.fn(),
}));

vi.mock("@/modules/admin", () => adminMocks);
vi.mock("@/modules/product", () => productMocks);
vi.mock("@/modules/producer", () => producerMocks);
vi.mock("@/modules/notification", () => notificationMocks);

import { GET } from "./route";

const secret = "test-cron-secret";

function request(authorization?: string): Request {
  const headers = new Headers();
  if (authorization) {
    headers.set("authorization", authorization);
  }
  return new Request("http://localhost/api/cron/every-day", { headers });
}

beforeEach(() => {
  producerMocks.checkProducerStripeAccounts.mockResolvedValue({
    checked: 0,
    failed: 0,
    notificationIds: [],
  });
  productMocks.deleteUnusedProductPhotos.mockResolvedValue({
    deleted: 0,
    failed: 0,
  });
  producerMocks.deleteUnusedProducerPhotos.mockResolvedValue({
    deleted: 0,
    failed: 0,
  });
  adminMocks.deleteUnusedHomeCarouselPhotos.mockResolvedValue({
    deleted: 0,
    failed: 0,
  });
  producerMocks.deleteExpiredShopApplications.mockResolvedValue(0);
  notificationMocks.sendNotification.mockResolvedValue("sent");
  vi.stubEnv("CRON_SECRET", secret);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe("1日1回の処理の入口", () => {
  it("秘密の値のない呼び出しと、違う値の呼び出しは、401 を返し、処理を呼ばない(TST-037)", async () => {
    expect((await GET(request())).status).toBe(401);
    expect((await GET(request("Bearer wrong-secret"))).status).toBe(401);
    expect(producerMocks.checkProducerStripeAccounts).not.toHaveBeenCalled();
    expect(productMocks.deleteUnusedProductPhotos).not.toHaveBeenCalled();
    expect(producerMocks.deleteUnusedProducerPhotos).not.toHaveBeenCalled();
    expect(adminMocks.deleteUnusedHomeCarouselPhotos).not.toHaveBeenCalled();
    expect(producerMocks.deleteExpiredShopApplications).not.toHaveBeenCalled();
  });

  it("残す期間を過ぎた出店の申し込みを削除し、例外のときは、500 を返す(OPS-052)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await GET(request(`Bearer ${secret}`))).status).toBe(200);
    expect(producerMocks.deleteExpiredShopApplications).toHaveBeenCalledTimes(
      1,
    );
    producerMocks.deleteExpiredShopApplications.mockRejectedValueOnce(
      new Error("接続できない"),
    );
    expect((await GET(request(`Bearer ${secret}`))).status).toBe(500);
  });

  it("生産者の Stripe のアカウントを突き合わせ、記録した知らせを送る(OPS-041、IF-083)", async () => {
    producerMocks.checkProducerStripeAccounts.mockResolvedValue({
      checked: 2,
      failed: 0,
      notificationIds: ["n1"],
    });

    const response = await GET(request(`Bearer ${secret}`));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(notificationMocks.sendNotification).toHaveBeenCalledWith("n1");
  });

  it("読み直せなかった生産者があるときは、500 を返し、記録した知らせは送る", async () => {
    producerMocks.checkProducerStripeAccounts.mockResolvedValue({
      checked: 1,
      failed: 1,
      notificationIds: ["n1"],
    });

    const response = await GET(request(`Bearer ${secret}`));

    expect(response.status).toBe(500);
    expect(notificationMocks.sendNotification).toHaveBeenCalledWith("n1");
  });

  it("突き合わせの処理が例外を投げたときは、500 を返す", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    producerMocks.checkProducerStripeAccounts.mockRejectedValue(
      new Error("接続できない"),
    );

    const response = await GET(request(`Bearer ${secret}`));

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ ok: false });
    // 1つが失敗しても、残りの処理は行う。
    expect(productMocks.deleteUnusedProductPhotos).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["商品の写真", productMocks.deleteUnusedProductPhotos],
    ["生産者のページの画像", producerMocks.deleteUnusedProducerPhotos],
    ["カルーセルの画像", adminMocks.deleteUnusedHomeCarouselPhotos],
  ])(
    "使われていない%sを消し、消せないものがあるときと、例外のときは、500 を返す(OPS-043)",
    async (_, deleteUnused) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      expect((await GET(request(`Bearer ${secret}`))).status).toBe(200);
      expect(deleteUnused).toHaveBeenCalledTimes(1);
      deleteUnused.mockResolvedValueOnce({ deleted: 2, failed: 1 });
      expect((await GET(request(`Bearer ${secret}`))).status).toBe(500);
      deleteUnused.mockRejectedValueOnce(new Error("接続できない"));
      expect((await GET(request(`Bearer ${secret}`))).status).toBe(500);
      // 1つが失敗しても、残りは行う。
      expect(productMocks.deleteUnusedProductPhotos).toHaveBeenCalledTimes(3);
      expect(producerMocks.deleteUnusedProducerPhotos).toHaveBeenCalledTimes(3);
      expect(adminMocks.deleteUnusedHomeCarouselPhotos).toHaveBeenCalledTimes(
        3,
      );
    },
  );
});
