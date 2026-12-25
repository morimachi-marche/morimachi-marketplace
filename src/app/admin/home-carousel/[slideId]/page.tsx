import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { BackLink } from "@/components/text-link";
import {
  getHomeCarouselSlide,
  HOME_CAROUSEL_HEADING_MAX_LENGTH,
  HOME_CAROUSEL_NOTE_MAX_LENGTH,
  homeCarouselPhotoUrl,
} from "@/modules/admin";

import { adminAccessToken } from "../../access-token";
import { DeleteSlide } from "../delete-slide";
import { SlideForm } from "../slide-form";
import { HOME_CAROUSEL_PATH } from "../state";

export const metadata: Metadata = {
  title: "カルーセルの画像の編集",
  robots: { index: false, follow: false },
};

// カルーセルの画像の編集(Issue #448。SCR-069)。カルーセルの一覧から開く。画像、見出し、一言、押したときに開くページを変える。
// 画像の削除も、ここで行う。2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。
export default function HomeCarouselEditPage({
  params,
}: PageProps<"/admin/home-carousel/[slideId]">) {
  return (
    <main className="mx-auto w-full max-w-form-wide flex-1 px-4 py-8">
      <h1 className="font-heading text-title">カルーセルの画像の編集</h1>
      {/* ログインの状態は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <HomeCarouselEdit params={params} />
      </Suspense>
    </main>
  );
}

async function HomeCarouselEdit({
  params,
}: Pick<PageProps<"/admin/home-carousel/[slideId]">, "params">) {
  const accessToken = await adminAccessToken();
  const { slideId } = await params;
  const slide = await getHomeCarouselSlide(accessToken, slideId);
  if (slide === null) {
    notFound();
  }
  return (
    <>
      <div className="mt-6">
        <SlideForm
          slide={{
            slideId: slide.slideId,
            photoPath: slide.photoPath,
            photoUrl: homeCarouselPhotoUrl(slide.photoPath),
            heading: slide.heading,
            note: slide.note,
            linkPath: slide.linkPath,
          }}
          headingMax={HOME_CAROUSEL_HEADING_MAX_LENGTH}
          noteMax={HOME_CAROUSEL_NOTE_MAX_LENGTH}
        />
      </div>
      <div className="mt-12">
        <DeleteSlide slideId={slide.slideId} heading={slide.heading} />
      </div>
      <p className="mt-6">
        <BackLink href={HOME_CAROUSEL_PATH}>カルーセルの一覧に戻る</BackLink>
      </p>
    </>
  );
}
