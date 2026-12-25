// 並べ替えの一覧(sortable-list.tsx)と、その入口(Server Action)が使う、順を変える操作の結果。
// at は、同じ結果が続いても、知らせ直すための値である。
//   moved: 動かした。unchanged: すでにその位置にある。
//   missing: ほかの画面で、削除されたか、数が変わったため、動かせなかった(一覧は読み直してある)。
export type SortableMoveState =
  | { status: "idle" }
  | {
      status: "moved" | "unchanged" | "missing";
      id: string;
      at: number;
    };

export const initialSortableMoveState: SortableMoveState = { status: "idle" };

// 並べ替えの一覧が送るフォームの値を読む。position は、1 から数えた、動かす先の位置である。
export function readMoveForm(formData: FormData): {
  id: string;
  position: number;
} {
  const text = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value : "";
  };
  return {
    id: text("id"),
    position: Number(text("position")),
  };
}
