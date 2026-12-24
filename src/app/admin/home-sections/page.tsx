import type { Metadata } from "next";
import { Suspense } from "react";

import { HOME_SECTIONS_MAX, listHomeSections } from "@/modules/admin";

import { adminAccessToken } from "../access-token";
import { HomeSectionListView } from "./home-section-list-view";
import { HOME_SECTION_LIST_RESULTS } from "./state";

export const metadata: Metadata = {
  title: "トップページのセクション",
  robots: { index: false, follow: false },
};

// トップページのセクションの一覧(Issue #436)。管理者の画面の最初の画面(SCR-046)から開く。
// 管理者が、トップページ(SCR-061)に並べるセクションを、追加し、並べ替える。編集と削除は、行を押して開く編集の画面で行う。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。オーナーとスタッフの両方が使える。
export default function HomeSectionListPage({
  searchParams,
}: PageProps<"/admin/home-sections">) {
  return (
    <main className="mx-auto w-full max-w-form-wide flex-1 px-4 py-8">
      <h1 className="font-heading text-title">トップページのセクション</h1>
      {/* ログインの状態は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <HomeSectionList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function HomeSectionList({
  searchParams,
}: Pick<PageProps<"/admin/home-sections">, "searchParams">) {
  const accessToken = await adminAccessToken();
  const sections = await listHomeSections(accessToken);
  const { result } = await searchParams;
  const message =
    typeof result === "string" &&
    Object.hasOwn(HOME_SECTION_LIST_RESULTS, result)
      ? HOME_SECTION_LIST_RESULTS[
          result as keyof typeof HOME_SECTION_LIST_RESULTS
        ]
      : null;
  return (
    <HomeSectionListView
      sections={sections}
      maxCount={HOME_SECTIONS_MAX}
      message={message}
    />
  );
}
