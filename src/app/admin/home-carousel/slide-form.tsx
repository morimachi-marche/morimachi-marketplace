"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import { buttonClass } from "@/components/button";
import { CarouselSlide } from "@/components/carousel-slide";
import {
  Field,
  fieldDescribedBy,
  FieldError,
  RequiredBadge,
  TextInput,
} from "@/components/field";
import { submitWithoutReset } from "@/components/form-submit";
import { errorCountTitle, Notice } from "@/components/notice";
import { ErrorFieldLinks, SubmitResult } from "@/components/submit-result";
import {
  PHOTO_SIGNED_OUT_MESSAGE,
  photoProblemMessage,
  sendPhoto,
  toPhotoJpeg,
} from "@/lib/photo-file";
import { characterLength } from "@/lib/text-length";

import {
  createCarouselPhotoUploadAction,
  createSlideAction,
  updateSlideAction,
} from "./actions";
import { initialHomeCarouselFormState } from "./state";

// カルーセルの画像の登録(slide を渡さない)と、編集(slide を渡す)のフォーム。画像、見出し、見出しの下の一言、押したときに開くページを入れる。
// 画像は、選んだときに JPEG に直して送り、送り終えた場所をフォームに入れる(商品の写真と同じ。SYS-025)。カルーセルに付くのは、保存したときである。
// 見出しと一言は、サイトが、写真の下側に重ねて出す。写真の主役が言葉に隠れないかを、登録の前に確かめられるよう、
// トップページでの見え方を、その場で示す(入れた画像と言葉が、すぐに反映される)。
// 誤りと保存の結果は、送信のボタンのすぐ上に示す(globals.css の「部品の決まり」)。

type Photo = { path: string; url: string };

export function SlideForm({
  slide,
  headingMax,
  noteMax,
}: {
  slide?: {
    slideId: string;
    photoPath: string;
    photoUrl: string;
    heading: string;
    note: string;
    linkPath: string;
  };
  headingMax: number;
  noteMax: number;
}) {
  const [state, formAction, pending] = useActionState(
    slide ? updateSlideAction : createSlideAction,
    initialHomeCarouselFormState,
  );
  const [photo, setPhoto] = useState<Photo | null>(
    slide ? { path: slide.photoPath, url: slide.photoUrl } : null,
  );
  const [heading, setHeading] = useState(slide?.heading ?? "");
  const [note, setNote] = useState(slide?.note ?? "");
  const [link, setLink] = useState(slide?.linkPath ?? "");
  const [uploading, setUploading] = useState(false);
  const [photoProblem, setPhotoProblem] = useState<string | null>(null);
  // 送ったあとに欄を変えたら、その欄の赤い文字を消す(送り直す前に、まだ誤りがあるように見せないため)。
  const [edited, setEdited] = useState<string[]>([]);
  const touch = (field: string) =>
    setEdited((fields) =>
      fields.includes(field) ? fields : [...fields, field],
    );
  const localUrls = useRef<string[]>([]);
  useEffect(() => {
    const urls = localUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  async function choose(file: File) {
    setPhotoProblem(null);
    setUploading(true);
    try {
      const jpeg = await toPhotoJpeg(file);
      const upload = await createCarouselPhotoUploadAction();
      if (upload.status === "signed_out") {
        setPhotoProblem(PHOTO_SIGNED_OUT_MESSAGE);
      } else {
        await sendPhoto(upload.uploadUrl, jpeg);
        const url = URL.createObjectURL(jpeg);
        localUrls.current.push(url);
        setPhoto({ path: upload.path, url });
        touch("photoPath");
      }
    } catch (cause) {
      setPhotoProblem(photoProblemMessage(file.name, cause));
    } finally {
      setUploading(false);
    }
  }

  const headingLength = characterLength(heading.trim());
  const noteLength = characterLength(note.trim());
  const invalid = (field: string) =>
    state.status === "invalid" &&
    state.fields.some((name) => name === field) &&
    !edited.includes(field);
  const tooLong = "長すぎるか、改行が入っています。1行で、短くしてください。";
  const errors = {
    photoPath:
      photoProblem ??
      (invalid("photoPath")
        ? "画像を選んでください。"
        : state.status === "photo_missing" && !edited.includes("photoPath")
          ? "画像を選んでから時間がたったため、保存できませんでした。もう一度、画像を選んでください。"
          : undefined),
    heading: invalid("heading")
      ? headingLength === 0
        ? "入力してください。"
        : tooLong
      : undefined,
    note: invalid("note") ? tooLong : undefined,
    linkPath: invalid("linkPath")
      ? link.trim() === ""
        ? "入力してください。"
        : "このサイトの中のページのアドレスを入れてください。ほかのサイトのページは、指定できません。"
      : undefined,
  };
  const errorFields = [
    errors.photoPath ? { id: "slide-photo", label: "画像" } : null,
    errors.heading ? { id: "slide-heading", label: "見出し" } : null,
    errors.note ? { id: "slide-note", label: "見出しの下の一言" } : null,
    errors.linkPath
      ? { id: "slide-link", label: "押したときに開くページ" }
      : null,
  ].filter((field) => field !== null);
  const allMissing =
    (!errors.photoPath || photo === null) &&
    (!errors.heading || headingLength === 0) &&
    !errors.note &&
    (!errors.linkPath || link.trim() === "");

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        setEdited([]);
        submitWithoutReset(formAction)(event);
      }}
      className="flex flex-col gap-5"
      noValidate
    >
      {slide ? (
        <input type="hidden" name="slideId" value={slide.slideId} />
      ) : null}
      <input type="hidden" name="photoPath" value={photo?.path ?? ""} />

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <span className="text-card font-bold">画像</span>
            <RequiredBadge />
          </div>
          <p id="slide-photo-hint" className="text-note text-text-muted">
            スマートフォンで撮った写真で大丈夫です。横向き(4:3)に切り抜いて表示します。写真の下の3分の1ほどに、見出しと一言が重なります。10MB
            まで。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {/* 入力欄は見えなくし、ボタンの形の label を押せるようにする。ファイルそのものはフォームで送らないため、name を付けない */}
          <input
            id="slide-photo"
            type="file"
            accept="image/*"
            aria-label="画像"
            aria-invalid={errors.photoPath !== undefined}
            aria-required
            aria-describedby={fieldDescribedBy("slide-photo", {
              hint: true,
              error: errors.photoPath,
            })}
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
            htmlFor="slide-photo"
            className={`${buttonClass({ variant: "outline" })} cursor-pointer peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-info peer-disabled:cursor-not-allowed peer-disabled:border-disabled peer-disabled:text-text-muted`}
          >
            {uploading
              ? "画像を送っています"
              : photo
                ? "別の画像に差し替える"
                : "画像を撮る・選ぶ"}
          </label>
        </div>
        <p role="status" className="sr-only">
          {uploading ? "画像を送っています。" : ""}
        </p>
        {errors.photoPath ? (
          <FieldError id="slide-photo-error">{errors.photoPath}</FieldError>
        ) : null}
      </div>

      <Field
        id="slide-heading"
        label="見出し"
        required
        hint="写真の上に、大きく出ます(例: 朝どれのとうもろこし)。"
        count={{ length: headingLength, max: headingMax }}
        error={errors.heading}
      >
        <TextInput
          id="slide-heading"
          name="heading"
          required
          value={heading}
          onChange={(event) => {
            setHeading(event.target.value);
            touch("heading");
          }}
          aria-invalid={errors.heading !== undefined}
          aria-describedby={fieldDescribedBy("slide-heading", {
            hint: true,
            count: true,
            error: errors.heading,
          })}
        />
      </Field>
      <Field
        id="slide-note"
        label="見出しの下の一言"
        hint="見出しの下に、小さく出ます。なくてもかまいません。"
        count={{ length: noteLength, max: noteMax }}
        error={errors.note}
      >
        <TextInput
          id="slide-note"
          name="note"
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
            touch("note");
          }}
          aria-invalid={errors.note !== undefined}
          aria-describedby={fieldDescribedBy("slide-note", {
            hint: true,
            count: true,
            error: errors.note,
          })}
        />
      </Field>

      <div
        role="group"
        aria-label="トップページでの見え方"
        className="flex flex-col gap-2 rounded-card bg-brand-surface p-4"
      >
        <p className="text-card font-bold">トップページでの見え方</p>
        <p className="text-note text-text-muted">
          写真の主役が、言葉に隠れていないかを確かめてください。
        </p>
        <div className="w-full max-w-[380px] self-center">
          <CarouselSlide
            photoUrl={photo?.url ?? null}
            heading={heading.trim() === "" ? "(見出し)" : heading.trim()}
            note={note.trim()}
            sizes="(min-width: 444px) 380px, 100vw"
          />
        </div>
      </div>

      <Field
        id="slide-link"
        label="押したときに開くページ"
        required
        hint="開きたいページ(商品ページ、森びとのページ、セクションの「もっと見る」のページなど)をブラウザーで開き、アドレスを写して、ここに貼り付けてください。このサイトの中のページだけを指定できます。"
        error={errors.linkPath}
      >
        <TextInput
          id="slide-link"
          name="link"
          required
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={link}
          onChange={(event) => {
            setLink(event.target.value);
            touch("linkPath");
          }}
          aria-invalid={errors.linkPath !== undefined}
          aria-describedby={fieldDescribedBy("slide-link", {
            hint: true,
            error: errors.linkPath,
          })}
        />
      </Field>

      <SubmitResult pending={pending}>
        {errorFields.length > 0 ? (
          <Notice
            kind="error"
            title={errorCountTitle(errorFields.length, { allMissing })}
          >
            <ErrorFieldLinks fields={errorFields} />
          </Notice>
        ) : state.status === "limit_reached" ? (
          <Notice kind="error">
            画像は、すでに上限の枚数まで登録されています。今ある画像を削除してから、登録してください。
          </Notice>
        ) : state.status === "rejected" ? (
          <Notice kind="error">
            保存できませんでした。入力を確かめて、もう一度送ってください。
          </Notice>
        ) : state.status === "saved" && edited.length === 0 ? (
          <Notice kind="info">変更を保存しました。</Notice>
        ) : null}
      </SubmitResult>
      <button
        type="submit"
        disabled={pending || uploading}
        className={buttonClass({ fullWidth: true })}
      >
        {slide ? "変更を保存する" : "画像を登録する"}
      </button>
    </form>
  );
}
