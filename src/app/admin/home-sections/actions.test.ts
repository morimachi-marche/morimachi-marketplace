import { beforeEach, describe, expect, it, vi } from "vitest";

// 入口は、入力を受け取り、モジュールを呼ぶだけである(SYS-050)。セクションの処理は、モジュールの単体テスト
// (src/modules/admin/home-sections.test.ts)と pgTAP のテストで確かめる。ここでは、モジュールと Next.js を置き換え、
// トップページのセクションの画面の入口の決まり(管理者だけが通ること、モジュールに渡す値、結果ごとの行き先と状態)を確かめる。

const mocks = vi.hoisted(() => ({
  adminAccessToken: vi.fn(),
  refresh: vi.fn(),
  createHomeSection: vi.fn(),
  updateHomeSection: vi.fn(),
  deleteHomeSection: vi.fn(),
  moveHomeSection: vi.fn(),
  moveHomeSectionItem: vi.fn(),
  addHomeSectionItem: vi.fn(),
  removeHomeSectionItem: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: mocks.refresh }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
  notFound: () => {
    throw new Error("notFound");
  },
}));
vi.mock("@/modules/account", () => ({ ADMIN_LOGIN_PATH: "/admin/login" }));
vi.mock("@/modules/admin", () => ({
  createHomeSection: mocks.createHomeSection,
  updateHomeSection: mocks.updateHomeSection,
  deleteHomeSection: mocks.deleteHomeSection,
  moveHomeSection: mocks.moveHomeSection,
  moveHomeSectionItem: mocks.moveHomeSectionItem,
  addHomeSectionItem: mocks.addHomeSectionItem,
  removeHomeSectionItem: mocks.removeHomeSectionItem,
}));
vi.mock("../access-token", () => ({
  adminAccessToken: mocks.adminAccessToken,
}));

import {
  addItemAction,
  createSectionAction,
  deleteSectionAction,
  moveItemAction,
  moveSectionAction,
  removeItemAction,
  updateSectionAction,
} from "./actions";

const SECTION_ID = "70000000-0000-4000-8000-000000000001";
const ITEM_ID = "71000000-0000-4000-8000-000000000001";
const TARGET_ID = "30000000-0000-4000-8000-000000000001";
const idle = { status: "idle" } as const;

function form(values: Record<string, string>): FormData {
  const formData = new FormData();
  for (const [name, value] of Object.entries(values)) {
    formData.set(name, value);
  }
  return formData;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.adminAccessToken.mockResolvedValue("access");
});

describe("2段階目を終えた管理者でないとき(AUTH-030)", () => {
  it("どの入口も、モジュールを呼ばない", async () => {
    mocks.adminAccessToken.mockRejectedValue(
      new Error("redirect:/admin/login"),
    );
    const data = form({ sectionId: SECTION_ID, itemId: ITEM_ID, id: ITEM_ID });

    for (const call of [
      () => createSectionAction(idle, data),
      () => updateSectionAction(idle, data),
      () => deleteSectionAction(data),
      () => moveSectionAction(idle, data),
      () => moveItemAction(idle, data),
      () => addItemAction(idle, data),
      () => removeItemAction(data),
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
    ["createHomeSection", () => createSectionAction(idle, form({}))],
    ["updateHomeSection", () => updateSectionAction(idle, form({}))],
    ["deleteHomeSection", () => deleteSectionAction(form({}))],
    ["moveHomeSection", () => moveSectionAction(idle, form({}))],
    ["moveHomeSectionItem", () => moveItemAction(idle, form({}))],
    ["addHomeSectionItem", () => addItemAction(idle, form({}))],
    ["removeHomeSectionItem", () => removeItemAction(form({}))],
  ] as const)(
    "モジュール(%s)が not_signed_in を返したときは、管理者の入口へ移る",
    async (name, call) => {
      mocks[name].mockResolvedValue({ status: "not_signed_in" });

      await expect(call()).rejects.toThrow("redirect:/admin/login");
    },
  );
});

describe("createSectionAction", () => {
  const data = form({ kind: "producer", heading: "見出し", note: "一言" });

  it("追加できたら、そのセクションの編集の画面へ移る", async () => {
    mocks.createHomeSection.mockResolvedValue({
      status: "saved",
      sectionId: SECTION_ID,
    });

    await expect(createSectionAction(idle, data)).rejects.toThrow(
      `redirect:/admin/home-sections/${SECTION_ID}?result=created`,
    );
    expect(mocks.createHomeSection).toHaveBeenCalledWith("access", {
      kind: "producer",
      heading: "見出し",
      note: "一言",
    });
  });

  it("見出しと一言の誤りと、種類を選んでいないことを、一緒に返す", async () => {
    mocks.createHomeSection.mockResolvedValue({
      status: "invalid",
      fields: ["heading"],
    });

    expect(
      await createSectionAction(idle, form({ heading: "", note: "" })),
    ).toEqual({ status: "invalid", fields: ["heading"], kind: true });
  });

  it("種類だけを選んでいないときは、種類の誤りを返す", async () => {
    mocks.createHomeSection.mockResolvedValue({
      status: "invalid",
      fields: [],
    });

    expect(
      await createSectionAction(idle, form({ heading: "見出し", note: "" })),
    ).toEqual({ status: "invalid", fields: [], kind: true });
  });

  it("データベースの決まりで断られたときと、上限のときは、その状態を返す", async () => {
    mocks.createHomeSection.mockResolvedValue({
      status: "invalid",
      fields: [],
    });
    expect(await createSectionAction(idle, data)).toEqual({
      status: "rejected",
    });

    mocks.createHomeSection.mockResolvedValue({ status: "limit_reached" });
    expect(await createSectionAction(idle, data)).toEqual({
      status: "limit_reached",
    });
  });
});

describe("updateSectionAction", () => {
  const data = form({ sectionId: SECTION_ID, heading: "見出し", note: "" });

  it("保存したら、その場で読み直し、保存したことを返す", async () => {
    mocks.updateHomeSection.mockResolvedValue({ status: "saved" });

    expect(await updateSectionAction(idle, data)).toMatchObject({
      status: "saved",
    });
    expect(mocks.updateHomeSection).toHaveBeenCalledWith("access", SECTION_ID, {
      heading: "見出し",
      note: "",
    });
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  it("誤りのある欄を返す。欄のない誤りは、断られたことを返す。どちらも、読み直さない", async () => {
    mocks.updateHomeSection.mockResolvedValue({
      status: "invalid",
      fields: ["note"],
    });
    expect(await updateSectionAction(idle, data)).toEqual({
      status: "invalid",
      fields: ["note"],
      kind: false,
    });

    mocks.updateHomeSection.mockResolvedValue({
      status: "invalid",
      fields: [],
    });
    expect(await updateSectionAction(idle, data)).toEqual({
      status: "rejected",
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it("削除されたセクションは、ページが見つからないことを示す", async () => {
    mocks.updateHomeSection.mockResolvedValue({ status: "not_found" });

    await expect(updateSectionAction(idle, data)).rejects.toThrow("notFound");
  });
});

describe("deleteSectionAction", () => {
  it("削除したら、セクションの一覧に戻り、結果を示す。すでにないときは、一覧を開き直す", async () => {
    const data = form({ sectionId: SECTION_ID });
    mocks.deleteHomeSection.mockResolvedValue({ status: "deleted" });
    await expect(deleteSectionAction(data)).rejects.toThrow(
      "redirect:/admin/home-sections?result=deleted",
    );
    expect(mocks.deleteHomeSection).toHaveBeenCalledWith("access", SECTION_ID);

    mocks.deleteHomeSection.mockResolvedValue({ status: "not_found" });
    await expect(deleteSectionAction(data)).rejects.toThrow(
      /^redirect:\/admin\/home-sections$/,
    );
  });
});

describe.each([
  ["moveSectionAction", moveSectionAction, "moveHomeSection", SECTION_ID],
  ["moveItemAction", moveItemAction, "moveHomeSectionItem", ITEM_ID],
] as const)("%s", (_name, action, moduleName, id) => {
  const data = form({ id, position: "3", via: "down" });

  it.each(["moved", "unchanged"] as const)(
    "%s のときは、その場で読み直し、動かした行と操作を返す",
    async (status) => {
      mocks[moduleName].mockResolvedValue({ status });

      expect(await action(idle, data)).toMatchObject({
        status,
        id,
        via: "down",
      });
      expect(mocks[moduleName]).toHaveBeenCalledWith("access", id, 3);
      expect(mocks.refresh).toHaveBeenCalledTimes(1);
    },
  );

  it.each(["not_found", "invalid"] as const)(
    "%s のときは、その場で読み直し、動かせなかったことを返す",
    async (status) => {
      mocks[moduleName].mockResolvedValue({ status });

      expect(await action(idle, data)).toMatchObject({
        status: "missing",
        id,
      });
      expect(mocks.refresh).toHaveBeenCalledTimes(1);
    },
  );
});

describe("addItemAction", () => {
  const data = form({ sectionId: SECTION_ID, targetId: TARGET_ID });

  it.each(["added", "already_added", "limit_reached", "not_listed"] as const)(
    "%s のときは、その場で読み直し、結果を返す",
    async (status) => {
      mocks.addHomeSectionItem.mockResolvedValue({ status });

      expect(await addItemAction(idle, data)).toEqual({ status });
      expect(mocks.addHomeSectionItem).toHaveBeenCalledWith(
        "access",
        SECTION_ID,
        TARGET_ID,
      );
      expect(mocks.refresh).toHaveBeenCalledTimes(1);
    },
  );

  it("削除されたセクションは、ページが見つからないことを示す", async () => {
    mocks.addHomeSectionItem.mockResolvedValue({ status: "not_found" });

    await expect(addItemAction(idle, data)).rejects.toThrow("notFound");
  });
});

describe("removeItemAction", () => {
  it.each(["removed", "not_found"] as const)(
    "%s のときは、その場で読み直す",
    async (status) => {
      mocks.removeHomeSectionItem.mockResolvedValue({ status });

      await removeItemAction(form({ itemId: ITEM_ID }));

      expect(mocks.removeHomeSectionItem).toHaveBeenCalledWith(
        "access",
        ITEM_ID,
      );
      expect(mocks.refresh).toHaveBeenCalledTimes(1);
    },
  );
});
