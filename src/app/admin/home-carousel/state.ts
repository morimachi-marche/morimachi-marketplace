import type { HomeCarouselField } from "@/modules/admin";

// トップページのカルーセルの画面(管理者の画面。Issue #448)の URL、フォームの状態、画面の言葉。

export const HOME_CAROUSEL_PATH = "/admin/home-carousel";
export const HOME_CAROUSEL_NEW_PATH = `${HOME_CAROUSEL_PATH}/new`;

export function homeCarouselEditPath(slideId: string): string {
  return `${HOME_CAROUSEL_PATH}/${slideId}`;
}

// 画像の登録と編集のフォームの状態。
//   idle: まだ送っていない。
//   invalid: 保存していない。fields は、誤りのある欄。
//   photo_missing: 画像が、ファイルの保存にない(送ってから時間がたった)。画像を選び直してもらう。
//   limit_reached: すでに上限の枚数がある(登録のとき)。
//   rejected: データベースの決まりで断られた(Next.js の確かめを通ったあとでは起きない)。
//   saved: 保存した(編集のとき。登録のときは、一覧へ移るため、返さない)。
export type HomeCarouselFormState =
  | { status: "idle" }
  | { status: "invalid"; fields: HomeCarouselField[] }
  | { status: "photo_missing" | "limit_reached" | "rejected" }
  | { status: "saved"; at: number };

export const initialHomeCarouselFormState: HomeCarouselFormState = {
  status: "idle",
};

// ほかのページから移ってきたときに、一覧のページの上に示す結果(?result=)。
export const HOME_CAROUSEL_LIST_RESULTS = {
  created: "画像を登録しました。",
  deleted: "画像を削除しました。",
} as const;
