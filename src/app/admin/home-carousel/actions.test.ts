import { beforeEach, describe, expect, it, vi } from "vitest";

// 入口は、入力を受け取り、モジュールを呼ぶだけである(SYS-050)。カルーセルの処理は、モジュールの単体テスト
// (src/modules/admin/home-carousel.test.ts)と pgTAP のテストで確かめる。ここでは、モジュールと Next.js を置き換え、
// トップページのカルーセルの画面の入口の決まり(管理者だけが通ること、モジュールに渡す値、結果ごとの行き先と状態)を確かめる。

const mocks = vi.hoisted(() => ({
  adminAccessToken: vi.fn(),
  refresh: vi.fn(),
  cookie: vi.fn(),
  createHomeCarouselPhotoUpload: vi.fn(),
  createHomeCarouselSlide: vi.fn(),
  updateHomeCarouselSlide: vi.fn(),
  deleteHomeCarouselSlide: vi.fn(),
  moveHomeCarouselSlide: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: mocks.refresh }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: mocks.cookie }),
}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
  notFound: () => {
    throw new Error("notFound");
  },
}));
vi.mock("@/modules/account", () => ({
  ADMIN_LOGIN_PATH: "/admin/login",
  LOGIN_COOKIE: { accessToken: "access-token-cookie" },
}));
vi.mock("@/modules/admin", () => ({
  createHomeCarouselPhotoUpload: mocks.createHomeCarouselPhotoUpload,
  createHomeCarouselSlide: mocks.createHomeCarouselSlide,
  updateHomeCarouselSlide: mocks.updateHomeCarouselSlide,
  deleteHomeCarouselSlide: mocks.deleteHomeCarouselSlide,
  moveHomeCarouselSlide: mocks.moveHomeCarouselSlide,
}));
vi.mock("../access-token", () => ({
  adminAccessToken: mocks.adminAccessToken,
}));

import {
  createCarouselPhotoUploadAction,
  createSlideAction,
  deleteSlideAction,
  moveSlideAction,
  updateSlideAction,
} from "./actions";

const SLIDE_ID = "72000000-0000-4000-8000-000000000001";
const idle = { status: "idle" } as const;
const values = {
  photoPath: "50000000-0000-4000-8000-000000000001.jpg",
  heading: "見出し",
  note: "一言",
  link: "/products",
};

function form(input: Record<string, string>): FormData {
  const formData = new FormData();
  for (const [name, value] of Object.entries(input)) {
    formData.set(name, value);
  }
  return formData;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.adminAccessToken.mockResolvedValue("access");
});

describe("2段階目を終えた管理者でないとき(AUTH-030)", () => {
  it("書き込みの入口は、どれも、モジュールを呼ばない", async () => {
    mocks.adminAccessToken.mockRejectedValue(
      new Error("redirect:/admin/login"),
    );
    const data = form({ ...values, slideId: SLIDE_ID, id: SLIDE_ID });

    for (const call of [
      () => createSlideAction(idle, data),
      () => updateSlideAction(idle, data),
      () => deleteSlideAction(data),
      () => moveSlideAction(idle, data),
    ]) {
      await expect(call()).rejects.toThrow("redirect:/admin/login");
    }
    for (const [name, mock] of Object.entries(mocks)) {
      if (name !== "adminAccessToken") {
        expect(mock).not.toHaveBeenCalled();
      }
    }
  });

  it.each([
    ["createHomeCarouselSlide", () => createSlideAction(idle, form({}))],
    ["updateHomeCarouselSlide", () => updateSlideAction(idle, form({}))],
    ["deleteHomeCarouselSlide", () => deleteSlideAction(form({}))],
    ["moveHomeCarouselSlide", () => moveSlideAction(idle, form({}))],
  ] as const)(
    "モジュール(%s)が not_signed_in を返したときは、管理者の入口へ移る",
    async (name, call) => {
      mocks[name].mockResolvedValue({ status: "not_signed_in" });

      await expect(call()).rejects.toThrow("redirect:/admin/login");
    },
  );
});

describe("createCarouselPhotoUploadAction", () => {
  it("ログインの Cookie のアクセストークンをモジュールに渡し、送る URL と場所を返す", async () => {
    mocks.cookie.mockReturnValue({ value: "access" });
    mocks.createHomeCarouselPhotoUpload.mockResolvedValue({
      path: values.photoPath,
      uploadUrl: "https://storage.test/upload",
    });

    expect(await createCarouselPhotoUploadAction()).toEqual({
      status: "ready",
      path: values.photoPath,
      uploadUrl: "https://storage.test/upload",
    });
    expect(mocks.cookie).toHaveBeenCalledWith("access-token-cookie");
    expect(mocks.createHomeCarouselPhotoUpload).toHaveBeenCalledWith("access");
  });

  it("モジュールが、管理者でないと答えたときは、ほかのページへ移さずに、signed_out を返す", async () => {
    mocks.cookie.mockReturnValue({ value: "access" });
    mocks.createHomeCarouselPhotoUpload.mockResolvedValue(null);

    expect(await createCarouselPhotoUploadAction()).toEqual({
      status: "signed_out",
    });
  });

  it("ログインの Cookie がないときは、モジュールを呼ばずに、signed_out を返す", async () => {
    mocks.cookie.mockReturnValue(undefined);

    expect(await createCarouselPhotoUploadAction()).toEqual({
      status: "signed_out",
    });
    expect(mocks.createHomeCarouselPhotoUpload).not.toHaveBeenCalled();
  });
});

describe("createSlideAction", () => {
  it("フォームの値をモジュールに渡し、登録できたら、一覧へ移って結果を示す", async () => {
    mocks.createHomeCarouselSlide.mockResolvedValue({
      status: "saved",
      slideId: SLIDE_ID,
    });

    await expect(createSlideAction(idle, form(values))).rejects.toThrow(
      "redirect:/admin/home-carousel?result=created",
    );
    expect(mocks.createHomeCarouselSlide).toHaveBeenCalledWith(
      "access",
      values,
    );
  });

  it("フォームにない値は、空の文字として渡す", async () => {
    mocks.createHomeCarouselSlide.mockResolvedValue({
      status: "invalid",
      fields: ["photoPath", "heading", "linkPath"],
    });

    expect(await createSlideAction(idle, form({}))).toEqual({
      status: "invalid",
      fields: ["photoPath", "heading", "linkPath"],
    });
    expect(mocks.createHomeCarouselSlide).toHaveBeenCalledWith("access", {
      photoPath: "",
      heading: "",
      note: "",
      link: "",
    });
  });

  it.each([
    [{ status: "invalid", fields: [] }, { status: "rejected" }],
    [{ status: "photo_missing" }, { status: "photo_missing" }],
    [{ status: "limit_reached" }, { status: "limit_reached" }],
  ])(
    "モジュールの結果 %o を、フォームの状態 %o にする",
    async (result, state) => {
      mocks.createHomeCarouselSlide.mockResolvedValue(result);

      expect(await createSlideAction(idle, form(values))).toEqual(state);
    },
  );
});

describe("updateSlideAction", () => {
  const data = form({ ...values, slideId: SLIDE_ID });

  it("画像の id とフォームの値をモジュールに渡し、保存したら、その場で読み直して、保存したことを返す", async () => {
    mocks.updateHomeCarouselSlide.mockResolvedValue({ status: "saved" });

    expect(await updateSlideAction(idle, data)).toMatchObject({
      status: "saved",
    });
    expect(mocks.updateHomeCarouselSlide).toHaveBeenCalledWith(
      "access",
      SLIDE_ID,
      values,
    );
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      { status: "invalid", fields: ["note"] },
      { status: "invalid", fields: ["note"] },
    ],
    [{ status: "invalid", fields: [] }, { status: "rejected" }],
    [{ status: "photo_missing" }, { status: "photo_missing" }],
  ])(
    "モジュールの結果 %o を、フォームの状態 %o にする",
    async (result, state) => {
      mocks.updateHomeCarouselSlide.mockResolvedValue(result);

      expect(await updateSlideAction(idle, data)).toEqual(state);
      expect(mocks.refresh).not.toHaveBeenCalled();
    },
  );

  it("記録にない画像は、見つからないページにする", async () => {
    mocks.updateHomeCarouselSlide.mockResolvedValue({ status: "not_found" });

    await expect(updateSlideAction(idle, data)).rejects.toThrow("notFound");
  });
});

describe("deleteSlideAction", () => {
  const data = form({ slideId: SLIDE_ID });

  it("削除したら、一覧へ移って結果を示す", async () => {
    mocks.deleteHomeCarouselSlide.mockResolvedValue({ status: "deleted" });

    await expect(deleteSlideAction(data)).rejects.toThrow(
      "redirect:/admin/home-carousel?result=deleted",
    );
    expect(mocks.deleteHomeCarouselSlide).toHaveBeenCalledWith(
      "access",
      SLIDE_ID,
    );
  });

  it("すでに削除されていたときは、結果を付けずに、一覧へ移る", async () => {
    mocks.deleteHomeCarouselSlide.mockResolvedValue({ status: "not_found" });

    await expect(deleteSlideAction(data)).rejects.toThrow(
      /^redirect:\/admin\/home-carousel$/,
    );
  });
});

describe("moveSlideAction", () => {
  const data = form({ id: SLIDE_ID, position: "3", via: "down" });

  it.each(["moved", "unchanged"] as const)(
    "モジュールが %s を返したら、その場で読み直し、動かした操作とともに返す",
    async (status) => {
      mocks.moveHomeCarouselSlide.mockResolvedValue({ status });

      expect(await moveSlideAction(idle, data)).toMatchObject({
        status,
        id: SLIDE_ID,
        via: "down",
      });
      expect(mocks.moveHomeCarouselSlide).toHaveBeenCalledWith(
        "access",
        SLIDE_ID,
        3,
      );
      expect(mocks.refresh).toHaveBeenCalledTimes(1);
    },
  );

  it.each(["not_found", "invalid"] as const)(
    "モジュールが %s を返したら、読み直して、動かせなかったことを返す",
    async (status) => {
      mocks.moveHomeCarouselSlide.mockResolvedValue({ status });

      expect(await moveSlideAction(idle, data)).toMatchObject({
        status: "missing",
        id: SLIDE_ID,
      });
      expect(mocks.refresh).toHaveBeenCalledTimes(1);
    },
  );
});
