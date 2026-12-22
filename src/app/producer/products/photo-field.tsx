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
  rectSortingStrategy,
  SortableContext,
  useSortable,
} from "@dnd-kit/sortable";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { buttonClass } from "@/components/button";
import { FieldError, RequiredBadge } from "@/components/field";

import type { PhotoUploadResult } from "./photo-actions";
import { PhotoFileError, sendPhoto, toPhotoJpeg } from "./photo-file";

// 商品の写真の欄(SCR-038。FR-328、FR-330)。選んだ写真を、その場で1枚ずつ送り、送り終えた写真の場所をフォームに入れる。
// 商品に付くのは、フォームを保存したときである。保存しなかった写真は、1日を過ぎると消える(OPS-043)。
// 枠は、いつも上限の数だけ並べ、空の枠は灰色のままにする(あと何枚入るかが、見て分かるようにする)。
// 順番は、写真を押したまま動かして変える。動かす操作が難しい人のために、写真を押して選び、「前へ」「後ろへ」でも動かせる
// (WCAG 2.2 の 2.5.7「ドラッグ動作」。動かす操作だけにしない)。削除は、写真の右上の × で行う。

// path は、写真の場所。url は、画面に示す画像の URL(選んだばかりの写真は、手元の画像の URL)。
export type FormPhoto = { path: string; url: string };

const ID = "product-photos";

export function PhotoField({
  photos,
  onChange,
  onUploadingChange,
  createUpload,
  maxCount,
  error,
}: {
  photos: FormPhoto[];
  onChange: (update: (current: FormPhoto[]) => FormPhoto[]) => void;
  // 送っている間は、保存のボタンを押せなくする。
  onUploadingChange: (uploading: boolean) => void;
  createUpload: () => Promise<PhotoUploadResult>;
  maxCount: number;
  error: string | undefined;
}) {
  const [progress, setProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [announcement, setAnnouncement] = useState("");
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const localUrls = useRef<string[]>([]);
  useEffect(() => {
    const urls = localUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);
  // マウスは、少し動かしたら動かし始める(押しただけのときは、選ぶ操作にする)。
  // 指は、押したまま少し待ったら動かし始める(すぐに動かしたときは、画面の送りにする)。
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 8 },
    }),
  );

  const uploading = progress !== null;
  const full = photos.length >= maxCount;
  const selectedIndex = photos.findIndex(
    (photo) => photo.path === selectedPath,
  );

  async function add(files: File[]) {
    const accepted = files.slice(0, maxCount - photos.length);
    const found: string[] = [];
    if (accepted.length < files.length) {
      found.push(
        `写真は${maxCount}枚までです。${files.length - accepted.length}枚は、加えていません。`,
      );
    }
    onUploadingChange(true);
    for (const [index, file] of accepted.entries()) {
      setProgress({ current: index + 1, total: accepted.length });
      try {
        const jpeg = await toPhotoJpeg(file);
        const upload = await createUpload();
        if (upload.status === "signed_out") {
          found.push(
            "ログインの期限が切れています。別のタブでログインしてから、写真を選び直してください。",
          );
          break;
        }
        await sendPhoto(upload.uploadUrl, jpeg);
        const url = URL.createObjectURL(jpeg);
        localUrls.current.push(url);
        onChange((current) => [...current, { path: upload.path, url }]);
      } catch (cause) {
        found.push(problemMessage(file.name, cause));
      }
    }
    setProblems(found);
    setProgress(null);
    onUploadingChange(false);
  }

  function move(index: number, to: number) {
    if (to < 0 || to >= photos.length || to === index) {
      return;
    }
    onChange((current) => arrayMove(current, index, to));
    setAnnouncement(`${index + 1}枚目の写真を、${to + 1}枚目に移しました。`);
  }

  function remove(index: number) {
    onChange((current) => current.filter((_, i) => i !== index));
    setAnnouncement(`${index + 1}枚目の写真を削除しました。`);
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) {
      return;
    }
    move(
      photos.findIndex((photo) => photo.path === active.id),
      photos.findIndex((photo) => photo.path === over.id),
    );
  }

  return (
    <fieldset
      className="flex flex-col gap-3"
      aria-describedby={error ? `${ID}-hint ${ID}-error` : `${ID}-hint`}
    >
      <legend className="sr-only">商品の写真</legend>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="text-card font-bold">
            商品の写真
          </span>
          <RequiredBadge />
        </div>
        <p id={`${ID}-hint`} className="text-note text-text-muted">
          {maxCount}
          枚まで。3枚以上あると、よく見てもらえます。1枚目が、一覧に出る写真になります。1枚
          10MB まで。撮影した場所の情報は、送る前に取り除きます。
        </p>
      </div>

      {/* 入力欄は見えなくし、枠の全体を押せるようにする。キーボードでは入力欄に移り、枠にフォーカスの線を出す。
          ファイルそのものはフォームで送らないため、name を付けない。 */}
      <input
        id={ID}
        type="file"
        accept="image/*"
        multiple
        disabled={uploading || full}
        className="peer sr-only"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          // 同じ写真を選び直したときも、選んだことが伝わるようにする。
          event.target.value = "";
          if (files.length > 0) {
            void add(files);
          }
        }}
      />
      <label
        htmlFor={ID}
        className="flex min-h-24 cursor-pointer items-center justify-center gap-2 rounded-card border-2 border-dashed border-brand bg-brand-surface px-4 text-center font-bold text-brand peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-info peer-disabled:cursor-not-allowed peer-disabled:border-border-strong peer-disabled:bg-disabled peer-disabled:text-text-muted"
      >
        <CameraIcon />
        {progress
          ? `写真を送っています(${progress.current} / ${progress.total}枚目)`
          : full
            ? `${maxCount}枚になりました`
            : "写真を撮る・選ぶ"}
      </label>
      <p role="status" className="sr-only">
        {progress ? "写真を送っています。" : announcement}
      </p>

      {problems.length > 0 ? (
        <div role="alert" className="flex flex-col gap-1">
          {problems.map((problem, index) => (
            <FieldError key={index} id={`${ID}-problem-${index}`}>
              {problem}
            </FieldError>
          ))}
        </div>
      ) : null}
      {error ? <FieldError id={`${ID}-error`}>{error}</FieldError> : null}

      <DndContext
        id={`${ID}-sort`}
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={onDragEnd}
        accessibility={{ announcements: NO_ANNOUNCEMENTS }}
      >
        <SortableContext
          items={photos.map((photo) => photo.path)}
          strategy={rectSortingStrategy}
        >
          <ol
            aria-label="商品の写真の枠"
            className="grid grid-cols-2 gap-2 tablet:grid-cols-4"
          >
            {photos.map((photo, index) => (
              <PhotoTile
                key={photo.path}
                photo={photo}
                index={index}
                selected={index === selectedIndex}
                disabled={uploading}
                onSelect={() =>
                  setSelectedPath(index === selectedIndex ? null : photo.path)
                }
                onRemove={() => remove(index)}
              />
            ))}
            {/* 空の枠。色を付けず、写真がないことが分かるようにする。1つも写真がないときは、最初の枠に「1枚目」と示す */}
            {Array.from({ length: maxCount - photos.length }, (_, index) => (
              <li
                key={`empty-${index}`}
                aria-hidden="true"
                className={`flex aspect-photo items-center justify-center rounded-input bg-photo text-note text-text-muted ${photos.length === 0 && index === 0 ? "border-2 border-brand" : ""}`}
              >
                {photos.length === 0 && index === 0 ? "1枚目" : null}
              </li>
            ))}
          </ol>
        </SortableContext>
      </DndContext>

      {photos.length >= 2 ? (
        <p className="text-note text-text-muted">
          順番を変えるには、写真を押したまま動かします。
        </p>
      ) : null}
      {selectedIndex >= 0 && photos.length >= 2 ? (
        <div className="flex flex-col gap-2 rounded-card bg-brand-surface p-3">
          <p className="text-card font-bold">
            {selectedIndex + 1}枚目の写真を選んでいます
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={uploading || selectedIndex === 0}
              onClick={() => move(selectedIndex, selectedIndex - 1)}
              className={buttonClass({ variant: "outline", fullWidth: true })}
            >
              前へ
            </button>
            <button
              type="button"
              disabled={uploading || selectedIndex === photos.length - 1}
              onClick={() => move(selectedIndex, selectedIndex + 1)}
              className={buttonClass({ variant: "outline", fullWidth: true })}
            >
              後ろへ
            </button>
          </div>
        </div>
      ) : null}
    </fieldset>
  );
}

// 並べ替えの読み上げは、この欄の知らせ(role="status")で行うため、部品の既定の英語の読み上げは出さない。
const NO_ANNOUNCEMENTS = {
  onDragStart: () => undefined,
  onDragOver: () => undefined,
  onDragEnd: () => undefined,
  onDragCancel: () => undefined,
};

// 写真の入った枠。枠の全体をつかんで動かせる。押すと選び、右上の × で削除する。
function PhotoTile({
  photo,
  index,
  selected,
  disabled,
  onSelect,
  onRemove,
}: {
  photo: FormPhoto;
  index: number;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
  onRemove: () => void;
}) {
  const { setNodeRef, listeners, transform, transition, isDragging } =
    useSortable({ id: photo.path, disabled });
  return (
    <li
      ref={setNodeRef}
      {...listeners}
      style={{
        transform: transform
          ? `translate3d(${Math.round(transform.x)}px, ${Math.round(transform.y)}px, 0)`
          : undefined,
        transition,
      }}
      className={`relative aspect-photo touch-manipulation select-none [-webkit-touch-callout:none] ${isDragging ? "z-10 opacity-80" : ""}`}
    >
      <input type="hidden" name="photoPaths" value={photo.path} />
      <button
        type="button"
        aria-pressed={selected}
        onClick={onSelect}
        className={`absolute inset-0 cursor-grab overflow-hidden rounded-input bg-photo ${selected ? "outline-3 outline-offset-2 outline-info" : ""} ${index === 0 ? "border-2 border-brand" : ""}`}
      >
        <Image
          src={photo.url}
          alt={`${index + 1}枚目の写真`}
          fill
          sizes="(min-width: 600px) 160px, 50vw"
          unoptimized={photo.url.startsWith("blob:")}
          draggable={false}
          className="object-cover"
        />
        {index === 0 ? (
          <span
            aria-hidden="true"
            className="absolute bottom-0 left-0 rounded-tr-input bg-brand px-1.5 text-note font-bold text-white"
          >
            1枚目
          </span>
        ) : null}
      </button>
      {/* 押す場所は 44px 四方。見た目の丸は小さくし、写真を隠さない */}
      <button
        type="button"
        aria-label={`${index + 1}枚目の写真を削除する`}
        disabled={disabled}
        onClick={onRemove}
        className="absolute top-0 right-0 flex size-11 items-start justify-end p-1 disabled:cursor-not-allowed"
      >
        <span className="flex size-6 items-center justify-center rounded-full border border-border-strong bg-white text-text">
          <CloseIcon />
        </span>
      </button>
    </li>
  );
}

function problemMessage(name: string, cause: unknown): string {
  if (cause instanceof PhotoFileError) {
    return cause.reason === "too_large"
      ? `「${name}」は、10MB を超えています。小さい写真を選んでください。`
      : `「${name}」は、写真として読み込めません。JPEG か PNG の写真を選んでください。`;
  }
  return `「${name}」を送れませんでした。電波のよい場所で、もう一度選んでください。`;
}

function CameraIcon() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}
