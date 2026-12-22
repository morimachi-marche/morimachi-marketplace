"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { buttonClass } from "@/components/button";
import {
  FieldError,
  fieldDescribedBy,
  RequiredBadge,
} from "@/components/field";
import {
  PHOTO_SIGNED_OUT_MESSAGE,
  photoProblemMessage,
  type PhotoUploadResult,
  sendPhoto,
  toPhotoJpeg,
} from "@/lib/photo-file";

// 森びとのページの画像を1枚だけ選ぶ欄(SCR-039。カバー画像 FR-289、プロフィール画像 FR-290、紹介の記事の画像 FR-291)。
// 選んだ画像は、その場で JPEG に直して送り、送り終えた場所をフォームに入れる(商品の写真と同じ)。ページに付くのは、
// フォームを保存したときである。保存しなかった画像は、1日を過ぎると消える(OPS-043)。
// 枠は、購入者が見るページと同じ形にし、切り抜かれ方をその場で見せる。

// path は、画像の場所。url は、画面に示す画像の URL(選んだばかりの画像は、手元の画像の URL)。
export type PagePhoto = { path: string; url: string };

// 枠の形。cover はカバー画像(16:9)、round はプロフィール画像(丸)、article は記事の画像(4:3)。
export type PagePhotoShape = "cover" | "round" | "article";

const SHAPES: Record<
  PagePhotoShape,
  { name: string; frame: string; sizes: string }
> = {
  cover: {
    name: "カバー画像",
    frame: "aspect-cover w-full rounded-card bg-photo",
    sizes: "(min-width: 672px) 640px, 100vw",
  },
  round: {
    name: "プロフィール画像",
    frame: "size-22 rounded-full bg-photo",
    sizes: "88px",
  },
  article: {
    name: "記事の画像",
    frame: "aspect-photo w-full rounded-card bg-photo",
    sizes: "(min-width: 672px) 640px, 100vw",
  },
};

export function PagePhotoField({
  id,
  name,
  label,
  hint,
  shape,
  photo,
  onChange,
  onUploadingChange,
  createUpload,
  removable = false,
  required = false,
  error,
}: {
  id: string;
  name: string;
  label: string;
  hint: string;
  shape: PagePhotoShape;
  photo: PagePhoto | null;
  onChange: (photo: PagePhoto | null) => void;
  // 送っている間は、保存のボタンを押せなくする。
  onUploadingChange: (uploading: boolean) => void;
  createUpload: () => Promise<PhotoUploadResult>;
  removable?: boolean;
  // 必ず要る画像に、「必須」の札を付ける(記事の画像)。
  required?: boolean;
  error: string | undefined;
}) {
  const [uploading, setUploading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const localUrls = useRef<string[]>([]);
  useEffect(() => {
    const urls = localUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  async function choose(file: File) {
    setProblem(null);
    setUploading(true);
    onUploadingChange(true);
    try {
      const jpeg = await toPhotoJpeg(file);
      const upload = await createUpload();
      if (upload.status === "signed_out") {
        setProblem(PHOTO_SIGNED_OUT_MESSAGE);
      } else {
        await sendPhoto(upload.uploadUrl, jpeg);
        const url = URL.createObjectURL(jpeg);
        localUrls.current.push(url);
        onChange({ path: upload.path, url });
      }
    } catch (cause) {
      setProblem(photoProblemMessage(file.name, cause));
    } finally {
      setUploading(false);
      onUploadingChange(false);
    }
  }

  const message = problem ?? error;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <span className="text-card font-bold">{label}</span>
          {required ? <RequiredBadge /> : null}
        </div>
        <p id={`${id}-hint`} className="text-note text-text-muted">
          {hint}
        </p>
      </div>
      <div
        className={`relative flex items-center justify-center overflow-hidden text-note text-text-muted ${SHAPES[shape].frame}`}
      >
        {photo ? (
          <Image
            src={photo.url}
            alt={`登録する${SHAPES[shape].name}`}
            fill
            sizes={SHAPES[shape].sizes}
            unoptimized={photo.url.startsWith("blob:")}
            className="object-cover"
          />
        ) : (
          <span aria-hidden="true">画像なし</span>
        )}
      </div>
      <input type="hidden" name={name} value={photo?.path ?? ""} />
      <div className="flex flex-wrap items-center gap-3">
        {/* 入力欄は見えなくし、ボタンの形の label を押せるようにする。ファイルそのものはフォームで送らないため、name を付けない */}
        <input
          id={id}
          type="file"
          accept="image/*"
          aria-label={label}
          aria-invalid={message !== undefined}
          aria-required={required || undefined}
          aria-describedby={fieldDescribedBy(id, { hint, error: message })}
          disabled={uploading}
          className="peer sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            // 同じ画像を選び直したときも、選んだことが伝わるようにする。
            event.target.value = "";
            if (file) {
              void choose(file);
            }
          }}
        />
        <label
          htmlFor={id}
          className={`${buttonClass({ variant: "outline" })} cursor-pointer peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-info peer-disabled:cursor-not-allowed peer-disabled:border-disabled peer-disabled:text-text-muted`}
        >
          {uploading
            ? "画像を送っています"
            : photo
              ? "別の画像に差し替える"
              : "画像を撮る・選ぶ"}
        </label>
        {removable && photo ? (
          <button
            type="button"
            disabled={uploading}
            onClick={() => onChange(null)}
            className={buttonClass({ variant: "text" })}
          >
            {SHAPES[shape].name}を削除する
          </button>
        ) : null}
      </div>
      <p role="status" className="sr-only">
        {uploading ? "画像を送っています。" : ""}
      </p>
      {message ? <FieldError id={`${id}-error`}>{message}</FieldError> : null}
    </div>
  );
}
