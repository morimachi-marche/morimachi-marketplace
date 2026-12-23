"use client";

import { useId, useState } from "react";

import { buttonClass } from "@/components/button";
import { Field, fieldDescribedBy, TextInput } from "@/components/field";
import { characterLength } from "@/lib/text-length";
import type { OwnProductsView } from "@/modules/product";

import { setSalesStopNoteAction, setSalesStoppedAction } from "./list-actions";

// 販売を止めた商品に添える、森びとの一言(FR-326)の部品。
// 一覧のカードには、ふだんは入力欄を出さない(見た目の案のとおり、一覧は見渡す場所にする)。
// 「販売を止める」を押したとき、または止めている商品の「一言を編集する」を押したときだけ、カードの中に欄を開く
// (下書きの「削除する」の確認と同じ出し方)。森びとが、止めるその場で一言を書けるようにするためである。

type Target = {
  productId: string;
  productName: string;
  // 今の一言。再開しても消さないため、販売中の商品も、前に止めたときの一言を持つことがある。
  note: string | null;
  // 一言の上限(モジュールの SALES_STOP_NOTE_MAX_LENGTH。ほかの画面と同じく、サーバーの部品から受け取る)。
  noteMaxLength: number;
  page: number;
  view: OwnProductsView;
};

// 販売中の商品の「販売を止める」。押すと、一言の欄と、もう一度「販売を止める」を開く。
// 欄には、前に止めたときの一言を初めから入れる(季節の商品は、同じ一言が合うことが多いため)。
export function StopSalesButton(props: Target) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={buttonClass({ variant: "outline", fullWidth: true })}
      >
        販売を止める
      </button>
    );
  }
  return (
    <NoteForm
      {...props}
      mode="stop"
      onCancel={() => setOpen(false)}
      className="col-span-2"
    />
  );
}

// 販売を止めている商品の、今の一言と「一言を編集する」。押すと、一言の欄を開く。
// 購入者に見えている言葉を、森びとが一覧で確かめられるようにする(古い一言に気づけるようにするため)。
export function SalesStopNote(props: Target) {
  const [open, setOpen] = useState(false);
  if (open) {
    return (
      <NoteForm
        {...props}
        mode="edit"
        onCancel={() => setOpen(false)}
        className="mt-3"
      />
    );
  }
  return (
    <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3">
      <p className="min-w-0 text-note break-words">
        {props.note === null ? (
          <span className="text-text-muted">お客さんへの一言はありません</span>
        ) : (
          <>
            <span className="text-text-muted">お客さんへの一言: </span>
            {props.note}
          </>
        )}
      </p>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`${buttonClass({ variant: "text" })} text-note`}
      >
        {props.note === null ? "一言を書く" : "一言を編集する"}
      </button>
    </div>
  );
}

function NoteForm({
  productId,
  productName,
  note,
  noteMaxLength,
  page,
  view,
  mode,
  onCancel,
  className,
}: Target & {
  // stop: 販売を止めて、一言を書く。edit: 止めている商品の一言だけを書き換える(販売の停止と再開は変えない)。
  mode: "stop" | "edit";
  onCancel: () => void;
  className: string;
}) {
  const id = useId();
  const [value, setValue] = useState(note ?? "");
  const count = {
    length: characterLength(value.trim()),
    max: noteMaxLength,
  };
  const over = count.length > count.max;
  const hint =
    "販売を止めている間、商品ページに出ます。例: 次は6月ごろに販売します";
  return (
    <form
      action={mode === "stop" ? setSalesStoppedAction : setSalesStopNoteAction}
      aria-label={`「${productName}」の${mode === "stop" ? "販売の停止" : "お客さんへの一言"}`}
      className={`flex flex-col gap-3 rounded-card border-2 border-border bg-white p-4 ${className}`}
    >
      <input type="hidden" name="productId" value={productId} />
      {/* 「一言を編集する」は、販売の停止を送らない(別の画面で再開した商品を、また止めないため) */}
      {mode === "stop" ? (
        <input type="hidden" name="stopped" value="true" />
      ) : null}
      <input type="hidden" name="page" value={page} />
      <input type="hidden" name="view" value={view} />
      {mode === "stop" ? (
        <p className="font-bold">
          販売を止めると、お客さんはこの商品を注文できなくなります。
        </p>
      ) : null}
      <Field id={id} label="お客さんへの一言(任意)" hint={hint} count={count}>
        <TextInput
          id={id}
          name="note"
          type="text"
          autoFocus
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-invalid={over || undefined}
          aria-describedby={fieldDescribedBy(id, { hint, count })}
        />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onCancel}
          className={buttonClass({ variant: "subtle", fullWidth: true })}
        >
          キャンセル
        </button>
        <button
          type="submit"
          disabled={over}
          className={buttonClass({ variant: "primary", fullWidth: true })}
        >
          {mode === "stop" ? "販売を止める" : "一言を保存する"}
        </button>
      </div>
    </form>
  );
}
