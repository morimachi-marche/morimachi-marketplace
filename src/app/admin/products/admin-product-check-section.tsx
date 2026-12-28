import type { ReactNode } from "react";

import { buttonClass } from "@/components/button";
import { Notice } from "@/components/notice";
import type { ProductCheckState } from "@/modules/product";

import { formatAdminDateTime } from "./admin-product-list-view";

// 商品の詳細(SCR-049)の「商品の確認」(Issue #466)。新しく公開した商品を確認済みにする操作と、気づいた点を森びとに伝える操作、
// その記録を示す。
// 「確認した」のボタンは、1つだけ出す。気づいた点を伝えて、まだ終えていないときは、それを終えるボタンである
// (伝えた時点で、商品は確認済みになる)。伝えていないときは、新しく公開した商品を確認済みにするボタンである。
// ページ(page.tsx)が読んだ値を受け取って示すだけにする(作業環境で、データベースなしに画面を確かめるため)。
// フォームは、ページが渡す(Server Actions と、入力の状態を持つ部品は、ここでは読み込まない)。
export function AdminProductCheckSection({
  state,
  canSendNote,
  checkForm,
  closeForm,
  noteForm,
}: {
  state: ProductCheckState;
  // 気づいた点を伝えられる商品か(お客さんに表示されている商品だけ)。
  canSendNote: boolean;
  checkForm: (button: ReactNode) => ReactNode;
  closeForm: (button: ReactNode) => ReactNode;
  noteForm: ReactNode;
}) {
  const open = state.notes.find((note) => note.closedAt === null) ?? null;
  const closed = state.notes.filter((note) => note.closedAt !== null);
  const confirmButton = (
    <button type="submit" className={buttonClass({ fullWidth: true })}>
      確認した
    </button>
  );
  return (
    <section aria-labelledby="product-check-heading" className="mt-10">
      <h2 id="product-check-heading" className="font-heading text-heading">
        商品の確認
      </h2>

      {open ? (
        <>
          <p className="mt-4">
            気づいた点を、森びとに伝えています(
            {formatAdminDateTime(open.sentAt)}
            )。修正するかどうかは、森びとが決めます。
          </p>
          <div className="mt-4 rounded-card border border-border p-3">
            <p className="text-note text-text-muted">伝えた内容</p>
            <p className="mt-1 break-all whitespace-pre-wrap">{open.body}</p>
          </div>
          {open.editedAt ? (
            <Notice kind="info" role="note" className="mt-4">
              森びとが、伝えたあとに商品を編集しました(
              {formatAdminDateTime(open.editedAt)}
              )。内容を確かめてから、「確認した」を押してください。
            </Notice>
          ) : null}
          <div className="mt-4">{closeForm(confirmButton)}</div>
          <p className="mt-2 text-note text-text-muted">
            押すと、森びとの画面の案内が消えます。森びとが修正しなかったときも、押して終えられます。
          </p>
        </>
      ) : state.check ? (
        <p className="mt-4">
          確認済み({formatAdminDateTime(state.check.checkedAt)}
          。確認した管理者: {state.check.checkedByEmail ?? "外した管理者"})
        </p>
      ) : (
        <>
          <p className="mt-4">
            新しく公開した商品です。まだ確認していません。内容を確かめたら、「確認した」を押してください。
          </p>
          <div className="mt-4">{checkForm(confirmButton)}</div>
          <p className="mt-2 text-note text-text-muted">
            確認したことは、管理者の画面にだけ記録します。お客さんと森びとには、示しません。
          </p>
        </>
      )}

      {!open && canSendNote ? (
        <>
          <h3 className="mt-8 font-heading text-price">
            気づいた点を森びとに伝える
          </h3>
          <p className="mt-2">
            テキストの誤りや説明の不足など、公開停止にするほどではない点を伝えます。商品は、公開のままです。修正するかどうかは、森びとが決めます。
          </p>
          {noteForm}
        </>
      ) : null}

      {closed.length > 0 ? (
        <>
          <h3 className="mt-8 font-heading text-price">
            気づいた点を伝えた記録
          </h3>
          <ul className="mt-2 space-y-3">
            {closed.map((note) => (
              <li
                key={note.sentAt}
                className="rounded-card border border-border p-3"
              >
                <p className="break-all whitespace-pre-wrap">{note.body}</p>
                <p className="mt-1 text-card">
                  伝えた日時: {formatAdminDateTime(note.sentAt)}
                  <br />
                  伝えた管理者: {note.sentByEmail ?? "外した管理者"}
                  <br />
                  確認を終えた日時:{" "}
                  {note.closedAt ? formatAdminDateTime(note.closedAt) : ""}
                  <br />
                  確認を終えた管理者: {note.closedByEmail ?? "外した管理者"}
                </p>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
