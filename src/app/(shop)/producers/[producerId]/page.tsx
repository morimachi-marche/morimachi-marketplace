import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ShareButton } from "@/components/share-button";
import { TextLink } from "@/components/text-link";
import { requireEnv } from "@/lib/env";
import { getPublicProducerProfile } from "@/modules/producer";

import { legalNoticePath, producerPagePath } from "./paths";

// 生産者のページ(SCR-010)。だれでも開ける(FR-210)。生産者が登録した表示名と紹介文を示し(FR-014)、
// 特定商取引法に基づく表記のページへのリンクを置く(FR-013)。表示名をまだ入れていない生産者のページも開ける
// (Stripe のアカウントのウェブサイトの項目に、この URL を入れているため)。役割が外れた生産者と、記録にない生産者は、
// 見つからないと示す(FR-163)。生産者の商品の一覧は、「商品の一覧と商品ページ」で足す。
// 画面では、生産者を「森びと」と書く(用語集)。
// 表示名を入れた生産者のページには、「シェアする」を置き(FR-308)、SNS で共有したときの題名を設定する(FR-310)。
// 準備中のページは、広めても中身がないため、「シェアする」を置かない。
export async function generateMetadata({
  params,
}: PageProps<"/producers/[producerId]">): Promise<Metadata> {
  const { producerId } = await params;
  const profile = await getPublicProducerProfile(producerId);
  const title = profile?.displayName ?? "森びとのページ";
  return {
    title,
    openGraph: {
      type: "website",
      title,
      url: new URL(producerPagePath(producerId), requireEnv("SITE_URL")),
      ...(profile?.introduction
        ? { description: shareDescription(profile.introduction) }
        : {}),
    },
  };
}

export default function ProducerPage({
  params,
}: PageProps<"/producers/[producerId]">) {
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      {/* 生産者の情報は、求めのたびに読むため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <Producer params={params} />
      </Suspense>
    </main>
  );
}

async function Producer({
  params,
}: Pick<PageProps<"/producers/[producerId]">, "params">) {
  const { producerId } = await params;
  const profile = await getPublicProducerProfile(producerId);
  if (!profile) {
    notFound();
  }
  return (
    <>
      <h1 className="font-heading text-title">
        {profile.displayName ?? "準備中の森びと"}
      </h1>
      {profile.displayName === null && (
        <p className="mt-6">この森びとのページは、準備中です。</p>
      )}
      {profile.introduction && (
        <p className="mt-6 whitespace-pre-wrap">{profile.introduction}</p>
      )}
      {profile.displayName !== null && (
        <div className="mt-6">
          <ShareButton
            url={new URL(
              producerPagePath(profile.producerId),
              requireEnv("SITE_URL"),
            ).toString()}
            text={`${profile.displayName} | 森町マルシェ`}
          />
        </div>
      )}
      <p className="mt-8">
        <TextLink href={legalNoticePath(profile.producerId)}>
          特定商取引法に基づく表記
        </TextLink>
      </p>
    </>
  );
}

// 共有したときの説明の文。紹介文の最初の100文字にする(長い文は、SNS の側で切られるため)。
function shareDescription(introduction: string): string {
  const oneLine = introduction.replace(/\s+/g, " ").trim();
  const chars = Array.from(oneLine);
  return chars.length > 100 ? `${chars.slice(0, 100).join("")}…` : oneLine;
}
