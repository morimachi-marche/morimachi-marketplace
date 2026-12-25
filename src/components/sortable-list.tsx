"use client";

import {
  type Announcements,
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  type UniqueIdentifier,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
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
  type SortableMoveState,
} from "./sortable-list-state";

// 順を変えられる一覧。順は、左のつまみを押したまま動かして変える。
// つまみだけを動かせるようにするのは、行の中のリンクやボタンを押す操作と、画面を上下に動かす操作と、ぶつからないようにするためである。
// キーボードでは、つまみに移り、スペースキー(か Enter キー)で持ち、上下の矢印キーで動かし、もう一度押して置く。Esc キーでやめる。
// 動かした順は、保存が終わる前に、先に画面に示す。保存は、action(Server Action)が行い、その場で一覧を読み直す。

export type SortableItem = {
  id: string;
  // 読み上げに使う名前(「〜の順番を変える」)。
  name: string;
  // 行の中身。
  content: ReactNode;
};

// つまみに移ったときに、読み上げで伝える操作の説明(部品の英語の説明の代わり)。
const SCREEN_READER_INSTRUCTIONS = {
  draggable:
    "順番を変えるには、スペースキーを押して持ち、上下の矢印キーで動かし、もう一度スペースキーを押して置きます。やめるときは、Esc キーを押します。",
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
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  // 動かしたあとは、同じ行のつまみに戻る(続けて動かせるようにする)。保存の間は、つまみを押せなくしているため、終わってから戻す。
  useEffect(() => {
    if (moveState.status !== "moved" && moveState.status !== "unchanged") {
      return;
    }
    document
      .getElementById(handleId(listId, moveState.id))
      ?.focus({ preventScroll: true });
  }, [moveState, listId]);

  // 動かしている間の、読み上げの文。置いたあとの位置は、保存が終わってから、下の role="status" の文で伝える。
  const position = (id: UniqueIdentifier) =>
    shown.findIndex((item) => item.id === id) + 1;
  const name = (id: UniqueIdentifier) =>
    shown.find((item) => item.id === id)?.name ?? "";
  const announcements: Announcements = {
    // 持った直後にも、今の位置で onDragOver が呼ばれるため、持ったことは、この文で伝える。
    onDragStart: () => undefined,
    onDragOver: ({ active, over }) =>
      over
        ? `「${name(active.id)}」を動かしています。${shown.length}件のうち${position(over.id)}番目です。`
        : undefined,
    onDragEnd: ({ active }) => `「${name(active.id)}」を置きました。`,
    onDragCancel: ({ active }) =>
      `「${name(active.id)}」を動かすのを、やめました。`,
  };

  function move(id: string, toIndex: number) {
    const fromIndex = shown.findIndex((item) => item.id === id);
    if (fromIndex === -1 || toIndex < 0 || toIndex >= shown.length) {
      return;
    }
    const formData = new FormData();
    formData.set("id", id);
    formData.set("position", String(toIndex + 1));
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
    );
  }

  return (
    <>
      {shown.length > 1 ? (
        <p className="flex items-start gap-2 rounded-card bg-brand-surface p-3 text-card">
          <span className="mt-0.5 shrink-0 text-brand">
            <GripIcon />
          </span>
          <span>を押したまま上下に動かすと、順番を変えられます。</span>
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
        accessibility={{
          announcements,
          screenReaderInstructions: SCREEN_READER_INSTRUCTIONS,
        }}
      >
        <SortableContext
          items={shown.map((item) => item.id)}
          strategy={verticalListSortingStrategy}
        >
          <ol aria-label={label} className="mt-2 border-t border-border">
            {shown.map((item) => (
              <Row
                key={item.id}
                listId={listId}
                item={item}
                count={shown.length}
                moving={moving}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
    </>
  );
}

function handleId(listId: string, id: string): string {
  return `${listId}-${id}-handle`;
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
  count,
  moving,
}: {
  listId: string;
  item: SortableItem;
  count: number;
  // 順の保存が終わるまで、次の操作を受け付けない。
  moving: boolean;
}) {
  const {
    setNodeRef,
    setActivatorNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: item.id,
    disabled: moving || count < 2,
    attributes: { roleDescription: "並べ替えのつまみ" },
  });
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
        // つまみ。指とマウスでは、押したまま動かす。キーボードでは、ここに移って、スペースキーと矢印キーで動かす
        <button
          ref={setActivatorNodeRef}
          id={handleId(listId, item.id)}
          type="button"
          data-drag-handle
          {...attributes}
          {...listeners}
          disabled={moving}
          aria-label={`「${item.name}」の順番を変える`}
          className="flex min-h-11 w-9 shrink-0 cursor-grab touch-none items-center justify-center self-stretch rounded-input text-text-muted focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-info active:cursor-grabbing disabled:cursor-not-allowed"
        >
          <GripIcon />
        </button>
      ) : null}
      <div className="min-w-0 flex-1">{item.content}</div>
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
