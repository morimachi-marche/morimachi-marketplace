"use client";

import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import {
  type ReactNode,
  startTransition,
  useActionState,
  useEffect,
  useId,
  useOptimistic,
} from "react";

import {
  initialSortableMoveState,
  type MoveVia,
  type SortableMoveState,
} from "./sortable-list-state";

// 順を変えられる一覧。こだわりの記事の一覧(src/app/producer/profile/articles/article-list-view.tsx)と同じ操作にする。
// 順は、左のつまみを押したまま動かすか、右の「↑」「↓」で1つずつ動かす(引いて動かす操作だけにしない。WCAG 2.2 の 2.5.7)。
// つまみだけを動かせるようにするのは、行の中のリンクやボタンを押す操作と、画面を上下に動かす操作と、ぶつからないようにするためである。
// 動かした順は、保存が終わる前に、先に画面に示す。保存は、action(Server Action)が行い、その場で一覧を読み直す。

export type SortableItem = {
  id: string;
  // 読み上げに使う名前(「〜を上へ動かす」)。
  name: string;
  // 行の中身。
  content: ReactNode;
};

// 動かしたことを、読み上げで伝えるのは、下の role="status" の文だけにする(部品の英語の知らせを出さない)。
const NO_ANNOUNCEMENTS = {
  onDragStart: () => undefined,
  onDragOver: () => undefined,
  onDragEnd: () => undefined,
  onDragCancel: () => undefined,
};

export function SortableList({
  items,
  label,
  action,
}: {
  items: SortableItem[];
  // 一覧の名前(読み上げに使う)。
  label: string;
  // 順を保存する入口。フォームの値(id、position、via)は、sortable-list-state.ts の readMoveForm で読む。
  action: (
    previous: SortableMoveState,
    formData: FormData,
  ) => Promise<SortableMoveState>;
}) {
  const [moveState, moveAction, moving] = useActionState(
    action,
    initialSortableMoveState,
  );
  const [shown, showOrder] = useOptimistic(items);
  const dndId = useId();
  const listId = useId();
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { distance: 4 } }),
  );
  // 動かしたあとは、同じ行の、同じ操作の場所に戻る(続けて動かせるようにする)。端に着いて押せなくなったときは、逆の向きのボタンに移る。
  useEffect(() => {
    if (moveState.status !== "moved" && moveState.status !== "unchanged") {
      return;
    }
    const order: MoveVia[] =
      moveState.via === "up"
        ? ["up", "down"]
        : moveState.via === "down"
          ? ["down", "up"]
          : ["drag"];
    const button = order
      .map((via) =>
        document.getElementById(controlId(listId, moveState.id, via)),
      )
      .find(
        (element): element is HTMLButtonElement =>
          element instanceof HTMLButtonElement && !element.disabled,
      );
    button?.focus({ preventScroll: moveState.via === "drag" });
  }, [moveState, listId]);

  function move(id: string, toIndex: number, via: MoveVia) {
    const fromIndex = shown.findIndex((item) => item.id === id);
    if (fromIndex === -1 || toIndex < 0 || toIndex >= shown.length) {
      return;
    }
    const formData = new FormData();
    formData.set("id", id);
    formData.set("position", String(toIndex + 1));
    formData.set("via", via);
    startTransition(() => {
      showOrder(arrayMove(shown, fromIndex, toIndex));
      moveAction(formData);
    });
  }

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) {
      return;
    }
    move(
      String(active.id),
      shown.findIndex((item) => item.id === over.id),
      "drag",
    );
  }

  return (
    <>
      {shown.length > 1 ? (
        <p className="flex items-start gap-2 rounded-card bg-brand-surface p-3 text-card">
          <span className="mt-0.5 shrink-0 text-brand">
            <GripIcon />
          </span>
          <span>
            を押したまま上下に動かすと、順番を変えられます。「↑」「↓」でも、1つずつ動かせます。
          </span>
        </p>
      ) : null}
      <p role="status" className="sr-only">
        {moveMessage(moveState, shown)}
      </p>
      <DndContext
        id={dndId}
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={onDragEnd}
        accessibility={{ announcements: NO_ANNOUNCEMENTS }}
      >
        <SortableContext
          items={shown.map((item) => item.id)}
          strategy={verticalListSortingStrategy}
        >
          <ol aria-label={label} className="mt-2 border-t border-border">
            {shown.map((item, index) => (
              <Row
                key={item.id}
                listId={listId}
                item={item}
                index={index}
                count={shown.length}
                moving={moving}
                onMove={move}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
    </>
  );
}

function controlId(listId: string, id: string, via: MoveVia): string {
  return `${listId}-${id}-${via}`;
}

// 順を変えた結果を、読み上げで伝える文。見た目では、行が動いたことで分かる。
function moveMessage(state: SortableMoveState, items: SortableItem[]): string {
  if (state.status === "idle") {
    return "";
  }
  if (state.status === "missing") {
    return "動かせませんでした。一覧を読み直しました。";
  }
  const index = items.findIndex((item) => item.id === state.id);
  if (index === -1) {
    return "";
  }
  return `「${items[index].name}」は、${items.length}件のうち${index + 1}番目です。`;
}

function Row({
  listId,
  item,
  index,
  count,
  moving,
  onMove,
}: {
  listId: string;
  item: SortableItem;
  index: number;
  count: number;
  // 順の保存が終わるまで、次の操作を受け付けない。
  moving: boolean;
  onMove: (id: string, toIndex: number, via: MoveVia) => void;
}) {
  const {
    setNodeRef,
    setActivatorNodeRef,
    listeners,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id, disabled: moving || count < 2 });
  return (
    <li
      ref={setNodeRef}
      style={{
        transform: transform
          ? `translate3d(${transform.x}px, ${transform.y}px, 0)`
          : undefined,
        transition,
      }}
      className={`flex items-center gap-1 border-b border-border bg-white py-2 ${
        isDragging ? "relative z-10 shadow-float" : ""
      }`}
    >
      {count > 1 ? (
        // つまみ。指とマウスで動かすためのもので、キーボードと読み上げでは、右の「↑」「↓」を使う
        <button
          ref={setActivatorNodeRef}
          id={controlId(listId, item.id, "drag")}
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          data-drag-handle
          disabled={moving}
          {...listeners}
          className="flex min-h-11 w-9 shrink-0 cursor-grab touch-none items-center justify-center self-stretch text-text-muted active:cursor-grabbing disabled:cursor-not-allowed"
        >
          <GripIcon />
        </button>
      ) : null}
      <div className="min-w-0 flex-1">{item.content}</div>
      {count > 1 ? (
        <div className="flex shrink-0 flex-col">
          {(["up", "down"] as const).map((via) => (
            <button
              key={via}
              id={controlId(listId, item.id, via)}
              type="button"
              disabled={
                moving || (via === "up" ? index === 0 : index === count - 1)
              }
              aria-label={`「${item.name}」を${via === "up" ? "上" : "下"}へ動かす`}
              onClick={() =>
                onMove(item.id, via === "up" ? index - 1 : index + 1, via)
              }
              className="flex size-11 items-center justify-center rounded-full text-brand hover:bg-brand-surface focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-info disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ArrowIcon direction={via} />
            </button>
          ))}
        </div>
      ) : null}
    </li>
  );
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      {children}
    </svg>
  );
}

function GripIcon() {
  return (
    <Icon>
      <path d="M5 8h14M5 12h14M5 16h14" />
    </Icon>
  );
}

function ArrowIcon({ direction }: { direction: "up" | "down" }) {
  return (
    <Icon>
      {direction === "up" ? (
        <path d="M12 19V5M6 11l6-6 6 6" />
      ) : (
        <path d="M12 5v14M6 13l6 6 6-6" />
      )}
    </Icon>
  );
}
