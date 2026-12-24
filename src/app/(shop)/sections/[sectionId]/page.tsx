import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";

import { getPublicHomeSection } from "@/modules/admin";

import { toHomeSectionData } from "../home-section-data";
import { HomeSectionPageView } from "./home-section-page-view";

// セクションのすべてを並べるページ(Issue #436)。トップページ(SCR-061)のセクションの「もっと見る」から開く。だれでも開ける。
// 並ぶのは、トップページのセクションと同じく、商品の一覧に出ている商品か、ページを公開している森びとだけである。
// 記録にないセクションと、出すものが1件もないセクションは、見つからないと示す(出すものがないセクションの有無を、外から分からないようにするため)。
// セクションは、求めのたびに読む(OPS-001)。
// 題名と本文で、同じ求めの間に、2回読まないようにする。
const getSection = cache(getPublicHomeSection);

export async function generateMetadata({
  params,
}: PageProps<"/sections/[sectionId]">): Promise<Metadata> {
  const { sectionId } = await params;
  const section = await getSection(sectionId);
  return { title: section?.heading ?? "ページが見つかりません" };
}

export default function HomeSectionPage({
  params,
}: PageProps<"/sections/[sectionId]">) {
  return (
    <Suspense>
      <Section params={params} />
    </Suspense>
  );
}

async function Section({
  params,
}: Pick<PageProps<"/sections/[sectionId]">, "params">) {
  const { sectionId } = await params;
  const section = await getSection(sectionId);
  if (section === null) {
    notFound();
  }
  return <HomeSectionPageView section={await toHomeSectionData(section)} />;
}
