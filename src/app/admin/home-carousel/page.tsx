import type { Metadata } from "next";
import { Suspense } from "react";

import {
  HOME_CAROUSEL_SLIDES_MAX,
  homeCarouselPhotoUrl,
  listHomeCarouselSlides,
} from "@/modules/admin";

import { adminAccessToken } from "../access-token";
import { HomeCarouselListView } from "./home-carousel-list-view";
import { HOME_CAROUSEL_LIST_RESULTS } from "./state";

export const metadata: Metadata = {
  title: "トップページのカルーセル",
  robots: { index: false, follow: false },
};

// トップページのカルーセルの画像の一覧(Issue #448。SCR-068)。管理者の画面の最初の画面(SCR-046)から開く。
// 管理者が、トップページ(SCR-061)のいちばん上に流す画像を、登録し、並べ替える。編集と削除は、行を押して開く編集の画面で行う。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。オーナーとスタッフの両方が使える。
export default function HomeCarouselListPage({
  searchParams,
}: PageProps<"/admin/home-carousel">) {
  return (
    <main className="mx-auto w-full max-w-form-wide flex-1 px-4 py-8">
      <h1 className="font-heading text-title">トップページのカルーセル</h1>
      {/* ログインの状態は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <HomeCarouselList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function HomeCarouselList({
  searchParams,
}: Pick<PageProps<"/admin/home-carousel">, "searchParams">) {
  const accessToken = await adminAccessToken();
  const slides = await listHomeCarouselSlides(accessToken);
  const { result } = await searchParams;
  const message =
    typeof result === "string" &&
    Object.hasOwn(HOME_CAROUSEL_LIST_RESULTS, result)
      ? HOME_CAROUSEL_LIST_RESULTS[
          result as keyof typeof HOME_CAROUSEL_LIST_RESULTS
        ]
      : null;
  return (
    <HomeCarouselListView
      slides={slides.map((slide) => ({
        slideId: slide.slideId,
        photoUrl: homeCarouselPhotoUrl(slide.photoPath),
        heading: slide.heading,
        note: slide.note,
        linkPath: slide.linkPath,
      }))}
      maxCount={HOME_CAROUSEL_SLIDES_MAX}
      message={message}
    />
  );
}
