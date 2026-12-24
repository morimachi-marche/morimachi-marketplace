"use client";

import { useActionState } from "react";

import { buttonClass } from "@/components/button";

import { addItemAction } from "../actions";
import { initialAddItemState } from "../state";

// 検索の結果の1件を、セクションに足すボタン。足すと、その場で一覧を読み直し、行が「追加済み」に変わる。
// 足せなかったときは、理由を、ボタンの場所に示す。
export function AddItemButton({
  sectionId,
  targetId,
  name,
}: {
  sectionId: string;
  targetId: string;
  name: string;
}) {
  const [state, formAction, pending] = useActionState(
    addItemAction,
    initialAddItemState,
  );
  if (state.status === "limit_reached" || state.status === "not_listed") {
    return (
      <p role="alert" className="text-note font-bold text-error">
        {state.status === "limit_reached"
          ? "上限の件数のため、追加できません。"
          : "公開されていないため、追加できません。"}
      </p>
    );
  }
  return (
    <form action={formAction}>
      <input type="hidden" name="sectionId" value={sectionId} />
      <input type="hidden" name="targetId" value={targetId} />
      <button
        type="submit"
        disabled={pending}
        aria-label={`「${name}」を追加する`}
        className={buttonClass({ variant: "outline", size: "sm" })}
      >
        追加する
      </button>
    </form>
  );
}
