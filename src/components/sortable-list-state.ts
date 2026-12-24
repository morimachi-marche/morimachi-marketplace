// 並べ替えの一覧(sortable-list.tsx)と、その入口(Server Action)が使う、順を変える操作の結果。
// via は、どの操作で動かしたか(動かしたあとに、同じ操作の場所に戻るため)。at は、同じ結果が続いても、知らせ直すための値である。
//   moved: 動かした。unchanged: すでにその位置にある。
//   missing: ほかの画面で、削除されたか、数が変わったため、動かせなかった(一覧は読み直してある)。
export type MoveVia = "up" | "down" | "drag";

export type SortableMoveState =
  | { status: "idle" }
  | {
      status: "moved" | "unchanged" | "missing";
      id: string;
      via: MoveVia;
      at: number;
    };

export const initialSortableMoveState: SortableMoveState = { status: "idle" };

// 並べ替えの一覧が送るフォームの値を読む。position は、1 から数えた、動かす先の位置である。
export function readMoveForm(formData: FormData): {
  id: string;
  position: number;
  via: MoveVia;
} {
  const text = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value : "";
  };
  const via = text("via");
  return {
    id: text("id"),
    position: Number(text("position")),
    via: via === "up" || via === "down" ? via : "drag",
  };
}
