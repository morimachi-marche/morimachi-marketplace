import type { Metadata } from "next";
import { Suspense } from "react";

import { BackLink } from "@/components/text-link";
import {
  HOME_SECTION_HEADING_MAX_LENGTH,
  HOME_SECTION_NOTE_MAX_LENGTH,
} from "@/modules/admin";

import { adminAccessToken } from "../../access-token";
import { SectionForm } from "../section-form";
import { HOME_SECTIONS_PATH } from "../state";

export const metadata: Metadata = {
  title: "セクションの追加",
  robots: { index: false, follow: false },
};

// セクションの追加(Issue #436)。並べるものの種類、見出し、一言を入れる。追加したあと、編集の画面で、並べるものを選ぶ。
export default function HomeSectionNewPage() {
  return (
    <main className="mx-auto w-full max-w-form-wide flex-1 px-4 py-8">
      <h1 className="font-heading text-title">セクションの追加</h1>
      {/* ログインの状態は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <HomeSectionNew />
      </Suspense>
    </main>
  );
}

async function HomeSectionNew() {
  await adminAccessToken();
  return (
    <>
      <p className="mt-6 mb-6">
        追加したあとに、並べる商品か森びとを選びます。
      </p>
      <SectionForm
        headingMax={HOME_SECTION_HEADING_MAX_LENGTH}
        noteMax={HOME_SECTION_NOTE_MAX_LENGTH}
      />
      <p className="mt-6">
        <BackLink href={HOME_SECTIONS_PATH}>セクションの一覧に戻る</BackLink>
      </p>
    </>
  );
}
