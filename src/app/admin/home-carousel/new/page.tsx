import type { Metadata } from "next";
import { Suspense } from "react";

import { BackLink } from "@/components/text-link";
import {
  HOME_CAROUSEL_HEADING_MAX_LENGTH,
  HOME_CAROUSEL_NOTE_MAX_LENGTH,
} from "@/modules/admin";

import { adminAccessToken } from "../../access-token";
import { SlideForm } from "../slide-form";
import { HOME_CAROUSEL_PATH } from "../state";

export const metadata: Metadata = {
  title: "カルーセルの画像の登録",
  robots: { index: false, follow: false },
};

// カルーセルの画像の登録(Issue #448。SCR-069)。画像、見出し、一言、押したときに開くページを入れる。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。
export default function HomeCarouselNewPage() {
  return (
    <main className="mx-auto w-full max-w-form-wide flex-1 px-4 py-8">
      <h1 className="font-heading text-title">カルーセルの画像の登録</h1>
      {/* ログインの状態は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <HomeCarouselNew />
      </Suspense>
    </main>
  );
}

async function HomeCarouselNew() {
  await adminAccessToken();
  return (
    <>
      <div className="mt-6">
        <SlideForm
          headingMax={HOME_CAROUSEL_HEADING_MAX_LENGTH}
          noteMax={HOME_CAROUSEL_NOTE_MAX_LENGTH}
        />
      </div>
      <p className="mt-6">
        <BackLink href={HOME_CAROUSEL_PATH}>カルーセルの一覧に戻る</BackLink>
      </p>
    </>
  );
}
