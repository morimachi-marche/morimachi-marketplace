import type { HomeSectionKind, HomeSectionTextField } from "@/modules/admin";

// トップページのセクションの画面(管理者の画面。Issue #436)の URL、フォームの状態、画面の言葉。

export const HOME_SECTIONS_PATH = "/admin/home-sections";
export const HOME_SECTION_NEW_PATH = `${HOME_SECTIONS_PATH}/new`;

export function homeSectionEditPath(sectionId: string): string {
  return `${HOME_SECTIONS_PATH}/${sectionId}`;
}

// 並べるものの種類の、画面の言葉。
export const HOME_SECTION_KIND_LABELS: Record<HomeSectionKind, string> = {
  producer: "森びと",
  product: "商品",
};

// 見出しと一言のフォームの状態(セクションの追加と、編集)。
//   idle: まだ送っていない。
//   invalid: 保存していない。fields は、誤りのある欄。kind は、種類を選んでいないとき。
//   limit_reached: すでに上限の数のセクションがある(追加のとき)。
//   rejected: データベースの決まりで断られた(Next.js の確かめを通ったあとでは起きない)。
//   saved: 保存した(編集のとき。追加のときは、編集の画面へ移るため、返さない)。
export type HomeSectionFormState =
  | { status: "idle" }
  | {
      status: "invalid";
      fields: HomeSectionTextField[];
      kind: boolean;
    }
  | { status: "limit_reached" | "rejected" }
  | { status: "saved"; at: number };

export const initialHomeSectionFormState: HomeSectionFormState = {
  status: "idle",
};

// セクションに足す操作の結果。足せたときは、一覧をその場で読み直すため、行が「追加済み」に変わる。
//   limit_reached: すでに上限の件数がある。not_listed: 公開されなくなったため、足せなかった。
export type AddItemState =
  | { status: "idle" }
  | { status: "added" | "already_added" | "limit_reached" | "not_listed" };

export const initialAddItemState: AddItemState = { status: "idle" };

// ほかのページから移ってきたときに、ページの上に示す結果(?result=)。
export const HOME_SECTION_LIST_RESULTS = {
  deleted: "セクションを削除しました。",
} as const;

export const HOME_SECTION_EDIT_RESULTS = {
  created:
    "セクションを追加しました。続けて、下の検索から、並べるものを追加してください。",
} as const;

// 編集の画面の、追加の節の id(検索したあとに、この節に戻る)。
export const ADD_ITEMS_ID = "add-items";
