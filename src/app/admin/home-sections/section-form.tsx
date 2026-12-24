"use client";

import { useActionState, useState } from "react";

import { buttonClass } from "@/components/button";
import { RadioGroup } from "@/components/choice";
import { Field, fieldDescribedBy, TextInput } from "@/components/field";
import { submitWithoutReset } from "@/components/form-submit";
import { errorCountTitle, Notice } from "@/components/notice";
import { ErrorFieldLinks, SubmitResult } from "@/components/submit-result";
import { characterLength } from "@/lib/text-length";

import { createSectionAction, updateSectionAction } from "./actions";
import { HOME_SECTION_KIND_LABELS, initialHomeSectionFormState } from "./state";

// セクションの見出しと一言のフォーム。追加(section を渡さない)と、編集(section を渡す)で使う。
// 並べるものの種類は、追加のときだけ選ぶ(選んだものが種類と合わなくなるため、あとから変えられない)。
// 誤りと保存の結果は、送信のボタンのすぐ上に示す(globals.css の「部品の決まり」)。
export function SectionForm({
  section,
  headingMax,
  noteMax,
}: {
  section?: { sectionId: string; heading: string; note: string };
  headingMax: number;
  noteMax: number;
}) {
  const [state, formAction, pending] = useActionState(
    section ? updateSectionAction : createSectionAction,
    initialHomeSectionFormState,
  );
  const [kind, setKind] = useState<string | undefined>(undefined);
  const [heading, setHeading] = useState(section?.heading ?? "");
  const [note, setNote] = useState(section?.note ?? "");
  // 送ったあとに欄を変えたら、その欄の赤い文字を消す(送り直す前に、まだ誤りがあるように見せないため)。
  const [edited, setEdited] = useState<string[]>([]);
  const touch = (field: string) =>
    setEdited((fields) =>
      fields.includes(field) ? fields : [...fields, field],
    );

  const headingLength = characterLength(heading.trim());
  const noteLength = characterLength(note.trim());
  const invalid = state.status === "invalid" ? state : null;
  const errors = {
    kind:
      invalid?.kind && !edited.includes("kind")
        ? "商品か森びとを選んでください。"
        : undefined,
    heading:
      invalid?.fields.includes("heading") && !edited.includes("heading")
        ? headingLength === 0
          ? "入力してください。"
          : "長すぎるか、改行が入っています。1行で、短くしてください。"
        : undefined,
    note:
      invalid?.fields.includes("note") && !edited.includes("note")
        ? "長すぎるか、改行が入っています。1行で、短くしてください。"
        : undefined,
  };
  const errorFields = [
    errors.kind ? { id: "section-kind", label: "並べるもの" } : null,
    errors.heading ? { id: "section-heading", label: "見出し" } : null,
    errors.note ? { id: "section-note", label: "見出しの下の一言" } : null,
  ].filter((field) => field !== null);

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
      {section ? (
        <input type="hidden" name="sectionId" value={section.sectionId} />
      ) : (
        <RadioGroup
          id="section-kind"
          name="kind"
          legend="並べるもの"
          required
          hint="追加したあとは、変えられません。"
          options={[
            {
              value: "producer",
              label: HOME_SECTION_KIND_LABELS.producer,
              description:
                "森びとのカバー画像(売っているものやサービスの画像)のカードを並べます。押すと、森びとのページが開きます。",
            },
            {
              value: "product",
              label: HOME_SECTION_KIND_LABELS.product,
              description:
                "商品のカードを並べます。押すと、商品ページが開きます。",
            },
          ]}
          value={kind}
          onChange={(value) => {
            setKind(value);
            touch("kind");
          }}
          error={errors.kind}
        />
      )}
      <Field
        id="section-heading"
        label="見出し"
        required
        hint="事実に基づく言葉にしてください(例: リピーター続出の商品、森町の癒しスポット)。"
        count={{ length: headingLength, max: headingMax }}
        error={errors.heading}
      >
        <TextInput
          id="section-heading"
          name="heading"
          required
          value={heading}
          onChange={(event) => {
            setHeading(event.target.value);
            touch("heading");
          }}
          aria-invalid={errors.heading !== undefined}
          aria-describedby={fieldDescribedBy("section-heading", {
            hint: true,
            count: true,
            error: errors.heading,
          })}
        />
      </Field>
      <Field
        id="section-note"
        label="見出しの下の一言"
        hint="見出しの下に、小さく出ます。なくてもかまいません。"
        count={{ length: noteLength, max: noteMax }}
        error={errors.note}
      >
        <TextInput
          id="section-note"
          name="note"
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
            touch("note");
          }}
          aria-invalid={errors.note !== undefined}
          aria-describedby={fieldDescribedBy("section-note", {
            hint: true,
            count: true,
            error: errors.note,
          })}
        />
      </Field>
      <SubmitResult pending={pending}>
        {errorFields.length > 0 ? (
          <Notice
            kind="error"
            title={errorCountTitle(errorFields.length, {
              allMissing: errorFields.every(
                (field) =>
                  field.id === "section-kind" ||
                  (field.id === "section-heading" && headingLength === 0),
              ),
            })}
          >
            <ErrorFieldLinks fields={errorFields} />
          </Notice>
        ) : state.status === "limit_reached" ? (
          <Notice kind="error">
            セクションは、すでに上限の数まで登録されています。今あるセクションを削除してから、追加してください。
          </Notice>
        ) : state.status === "rejected" ? (
          <Notice kind="error">
            保存できませんでした。見出しと一言を確かめて、もう一度送ってください。
          </Notice>
        ) : state.status === "saved" && edited.length === 0 ? (
          <Notice kind="info">変更を保存しました。</Notice>
        ) : null}
      </SubmitResult>
      <button
        type="submit"
        disabled={pending}
        className={buttonClass({ fullWidth: true })}
      >
        {section ? "変更を保存する" : "セクションを追加する"}
      </button>
    </form>
  );
}
