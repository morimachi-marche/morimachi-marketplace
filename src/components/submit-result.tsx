"use client";

import { type MouseEvent, type ReactNode, useEffect, useRef } from "react";

import { TEXT_LINK_CLASS } from "./text-link";

// フォームを送った結果(誤りの帯、保存の結果)を置く場所。送信のボタンのすぐ上に置く(globals.css の「部品の決まり」)。
// 送り終えたときと、結果のあるページが開いたときに、結果が画面の外にあれば、見える所まで画面を動かす。
// 保存のあとに同じページを開き直すと、画面がページの上に戻ることがあるためである。すでに見えているときは、動かさない。
export function SubmitResult({
  pending,
  children,
}: {
  pending: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!pending && element && element.childElementCount > 0) {
      element.scrollIntoView({ block: "nearest" });
    }
  }, [pending]);
  return (
    // 下の余白(scroll-mb)は、結果と一緒に、すぐ下のボタンも見えるようにするため
    <div ref={ref} className="scroll-mt-4 scroll-mb-20 empty:hidden">
      {children}
    </div>
  );
}

// 誤りの帯に並べる、直す欄。id は入力欄の id(選ぶ項目では、まとまりの id)。
export type ErrorField = { id: string; label: string };

// 直す欄の名前を並べる。押すと、その欄に移り、すぐに入力できる。
export function ErrorFieldLinks({ fields }: { fields: ErrorField[] }) {
  return (
    <ul className="flex flex-wrap gap-x-5">
      {fields.map((field) => (
        <li key={field.id}>
          <a
            href={`#${field.id}`}
            onClick={(event) => moveToField(event, field.id)}
            className={`inline-flex min-h-11 items-center ${TEXT_LINK_CLASS}`}
          >
            {field.label}
          </a>
        </li>
      ))}
    </ul>
  );
}

function moveToField(event: MouseEvent, id: string) {
  const element = document.getElementById(id);
  if (!element) {
    return;
  }
  event.preventDefault();
  // 選ぶ項目のまとまり(fieldset)では、選んである選択肢か、最初の選択肢に移る。
  const target = element.matches("fieldset")
    ? (element.querySelector<HTMLElement>("input:checked:enabled") ??
      element.querySelector<HTMLElement>("input:enabled") ??
      element)
    : element;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "center" });
}
