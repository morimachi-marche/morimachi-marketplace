"use client";

import { useActionState, useState } from "react";

import { Field, fieldDescribedBy, INPUT_CLASS } from "@/components/field";
import { submitWithoutReset } from "@/components/form-submit";
import { errorCountTitle, Notice } from "@/components/notice";
import { ErrorFieldLinks, SubmitResult } from "@/components/submit-result";
import { Textarea } from "@/components/textarea";
import { normalizeNewlines } from "@/lib/newlines";
import { characterLength } from "@/lib/text-length";
import type {
  ArticleField,
  ArticleInput,
  ArticleInputError,
} from "@/modules/producer";

import { SubmitButton } from "../form-parts";
import { type PagePhoto, PagePhotoField } from "../page-photo-field";
import { createProducerPhotoUploadAction } from "../photo-actions";
import { saveArticleAction } from "./actions";
import {
  ARTICLE_FORM_ID,
  ARTICLE_LABELS,
  articleErrorMessage,
  initialArticleFormState,
} from "./state";

// 紹介の記事(こだわり)の登録と更新のフォーム(FR-291)。画像、見出し、本文の3つとも要る。
// 画像は、選んだときに送り、送り終えた場所をフォームに入れる(ページの画像と同じ)。記事に付くのは、保存したときである。

export type ArticleFormLimits = {
  headingMaxLength: number;
  bodyMaxLength: number;
  maxCount: number;
};

export function ArticleForm({
  articleId,
  initial,
  initialPhoto,
  limits,
}: {
  // 更新する記事の id。新しい記事のときは null。
  articleId: string | null;
  initial: Pick<ArticleInput, "heading" | "body">;
  initialPhoto: PagePhoto | null;
  limits: ArticleFormLimits;
}) {
  const [state, formAction, pending] = useActionState(
    saveArticleAction,
    initialArticleFormState,
  );
  const [texts, setTexts] = useState(initial);
  const [photo, setPhoto] = useState(initialPhoto);
  const [uploading, setUploading] = useState(false);
  const values: ArticleInput = { ...texts, photoPath: photo?.path ?? "" };
  // 送ったあとに値を変えた欄の誤りは、送り直す前に消す。送った値の改行は、ブラウザーが CRLF に変えているため、そろえてから比べる。
  const errors: Partial<Record<ArticleField, ArticleInputError>> = {};
  if (state.status === "invalid") {
    for (const field of Object.keys(state.errors) as ArticleField[]) {
      if (
        normalizeNewlines(state.input[field]) ===
        normalizeNewlines(values[field])
      ) {
        errors[field] = state.errors[field];
      }
    }
  }
  const message = (field: ArticleField) =>
    errors[field] ? articleErrorMessage(field, errors[field]) : undefined;
  const id = (field: ArticleField) => `${ARTICLE_FORM_ID}-${field}`;
  const fields = (Object.keys(ARTICLE_LABELS) as ArticleField[]).filter(
    (field) => errors[field],
  );

  return (
    <form
      action={formAction}
      onSubmit={submitWithoutReset(formAction)}
      className="space-y-6"
      noValidate
    >
      <input type="hidden" name="articleId" value={articleId ?? ""} />
      <PagePhotoField
        id={id("photoPath")}
        name="photoPath"
        label={ARTICLE_LABELS.photoPath}
        hint="スマートフォンで撮った写真で大丈夫です。スマートフォンを横にして撮ると、きれいに収まります。10MB まで。"
        shape="article"
        required
        photo={photo}
        onChange={setPhoto}
        onUploadingChange={setUploading}
        createUpload={createProducerPhotoUploadAction}
        error={message("photoPath")}
      />
      <Field
        id={id("heading")}
        label={ARTICLE_LABELS.heading}
        required
        hint={`${limits.headingMaxLength}文字まで。例: 注文を受けてから焙煎します`}
        error={message("heading")}
      >
        <input
          id={id("heading")}
          name="heading"
          type="text"
          autoComplete="off"
          maxLength={limits.headingMaxLength}
          required
          value={texts.heading}
          onChange={(event) =>
            setTexts((current) => ({ ...current, heading: event.target.value }))
          }
          aria-invalid={errors.heading !== undefined}
          aria-describedby={fieldDescribedBy(id("heading"), {
            hint: true,
            error: message("heading"),
          })}
          className={INPUT_CLASS}
        />
      </Field>
      <Field
        id={id("body")}
        label={ARTICLE_LABELS.body}
        required
        count={{
          length: characterLength(texts.body),
          max: limits.bodyMaxLength,
        }}
        error={message("body")}
      >
        <Textarea
          id={id("body")}
          name="body"
          rows={6}
          maxLength={limits.bodyMaxLength}
          required
          value={texts.body}
          onChange={(event) =>
            setTexts((current) => ({ ...current, body: event.target.value }))
          }
          aria-invalid={errors.body !== undefined}
          aria-describedby={fieldDescribedBy(id("body"), {
            count: true,
            error: message("body"),
          })}
        />
      </Field>
      <SubmitResult pending={pending}>
        {state.status === "idle" ? null : fields.length > 0 ? (
          <Notice
            kind="error"
            title={errorCountTitle(fields.length, {
              allMissing: fields.every((field) => errors[field] === "required"),
            })}
          >
            <ErrorFieldLinks
              fields={fields.map((field) => ({
                id: id(field),
                label: ARTICLE_LABELS[field],
              }))}
            />
          </Notice>
        ) : state.failure === "limit_reached" ? (
          <Notice kind="error">
            記事は{limits.maxCount}
            件まで登録できます。すでに{limits.maxCount}
            件あるため、登録できませんでした。今ある記事を削除してから、登録してください。
          </Notice>
        ) : state.failure === "rejected" ? (
          <Notice kind="error">
            保存できませんでした。入力を確かめてください。
          </Notice>
        ) : null}
      </SubmitResult>
      <SubmitButton
        pending={pending}
        disabled={uploading}
        label={articleId === null ? "記事を登録する" : "変更を保存する"}
      />
    </form>
  );
}
