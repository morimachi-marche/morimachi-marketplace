import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// 入口は、だれのリクエストかを確かめ、モジュールを呼ぶだけである(SYS-050)。モジュールの処理は、モジュールの単体テストで確かめる
// (src/modules/notification/send.serial.test.ts)。ここでは、モジュールを置き換え、秘密の値のない呼び出しを受け付けないこと(TST-037)と、
// 5分ごとの処理(OPS-035、OPS-051)を呼ぶことを確かめる。

const notificationMocks = vi.hoisted(() => ({
  resendUnsentNotifications: vi.fn(),
}));

const producerMocks = vi.hoisted(() => ({
  replaceHiddenProducerPagePhotos: vi.fn(),
}));

vi.mock("@/modules/notification", () => notificationMocks);
const productMocks = vi.hoisted(() => ({
  replaceHiddenProductPhotos: vi.fn(),
}));

vi.mock("@/modules/producer", () => producerMocks);
vi.mock("@/modules/product", () => productMocks);

import { GET } from "./route";

const secret = "test-cron-secret";

function request(authorization?: string): Request {
  const headers = new Headers();
  if (authorization) {
    headers.set("authorization", authorization);
  }
  return new Request("http://localhost/api/cron/every-5-minutes", { headers });
}

beforeEach(() => {
  notificationMocks.resendUnsentNotifications.mockResolvedValue(undefined);
  producerMocks.replaceHiddenProducerPagePhotos.mockResolvedValue({
    replaced: 0,
    failed: 0,
  });
  productMocks.replaceHiddenProductPhotos.mockResolvedValue({
    replaced: 0,
    failed: 0,
  });
  vi.stubEnv("CRON_SECRET", secret);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe("5分ごとの処理の入口", () => {
  it("秘密の値のない呼び出しと、違う値の呼び出しは、401 を返し、処理を呼ばない(TST-037)", async () => {
    expect((await GET(request())).status).toBe(401);
    expect((await GET(request("Bearer wrong-secret"))).status).toBe(401);
    expect(notificationMocks.resendUnsentNotifications).not.toHaveBeenCalled();
    expect(
      producerMocks.replaceHiddenProducerPagePhotos,
    ).not.toHaveBeenCalled();
    expect(productMocks.replaceHiddenProductPhotos).not.toHaveBeenCalled();
  });

  it("秘密の値が合う呼び出しは、メールの送り直しと、公開停止にしたページの画像と、公開停止にした商品の写真の置き換えを呼び、成功を返す(OPS-035、OPS-051)", async () => {
    const response = await GET(request(`Bearer ${secret}`));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(notificationMocks.resendUnsentNotifications).toHaveBeenCalledTimes(
      1,
    );
    expect(producerMocks.replaceHiddenProducerPagePhotos).toHaveBeenCalledTimes(
      1,
    );
    // 商品の写真は、商品を渡さずに呼ぶ(すべての商品の残りを置き換える)。
    expect(productMocks.replaceHiddenProductPhotos).toHaveBeenCalledTimes(1);
    expect(productMocks.replaceHiddenProductPhotos).toHaveBeenCalledWith();
  });

  it("メールの送り直しが例外を投げたときは、500 を返す。画像の置き換えは行う", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    notificationMocks.resendUnsentNotifications.mockRejectedValue(
      new Error("接続できない"),
    );

    const response = await GET(request(`Bearer ${secret}`));

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ ok: false });
    expect(producerMocks.replaceHiddenProducerPagePhotos).toHaveBeenCalledTimes(
      1,
    );
    expect(productMocks.replaceHiddenProductPhotos).toHaveBeenCalledTimes(1);
  });

  it("画像の置き換えが、例外を投げたときと、途中で終わった画像を返したときは、500 を返す(OPS-051)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    producerMocks.replaceHiddenProducerPagePhotos.mockRejectedValueOnce(
      new Error("接続できない"),
    );
    const thrown = await GET(request(`Bearer ${secret}`));
    expect(thrown.status).toBe(500);
    expect(await thrown.json()).toEqual({ ok: false });

    producerMocks.replaceHiddenProducerPagePhotos.mockResolvedValueOnce({
      replaced: 2,
      failed: 1,
    });
    const partial = await GET(request(`Bearer ${secret}`));
    expect(partial.status).toBe(500);
    expect(await partial.json()).toEqual({ ok: false });
  });

  it("ページの画像の置き換えが例外を投げても、商品の写真の置き換えは行う", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    producerMocks.replaceHiddenProducerPagePhotos.mockRejectedValue(
      new Error("接続できない"),
    );

    const response = await GET(request(`Bearer ${secret}`));

    expect(response.status).toBe(500);
    expect(productMocks.replaceHiddenProductPhotos).toHaveBeenCalledTimes(1);
  });

  it("商品の写真の置き換えが、例外を投げたときと、途中で終わった写真を返したときは、500 を返す(OPS-051)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    productMocks.replaceHiddenProductPhotos.mockRejectedValueOnce(
      new Error("接続できない"),
    );
    const thrown = await GET(request(`Bearer ${secret}`));
    expect(thrown.status).toBe(500);
    expect(await thrown.json()).toEqual({ ok: false });

    productMocks.replaceHiddenProductPhotos.mockResolvedValueOnce({
      replaced: 2,
      failed: 1,
    });
    const partial = await GET(request(`Bearer ${secret}`));
    expect(partial.status).toBe(500);
    expect(await partial.json()).toEqual({ ok: false });

    // 置き換えを終えたときは、成功を返す。
    productMocks.replaceHiddenProductPhotos.mockResolvedValueOnce({
      replaced: 3,
      failed: 0,
    });
    const done = await GET(request(`Bearer ${secret}`));
    expect(done.status).toBe(200);
  });
});
