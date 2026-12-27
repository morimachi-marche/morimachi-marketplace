import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { SiteTabs } from "@/components/site-tabs";
import {
  listPublicProducers,
  producerPhotoUrl,
  PUBLIC_PRODUCERS_PAGE_SIZE,
} from "@/modules/producer";

import { producerListPath } from "./paths";
import { ProducerListView } from "./producer-list-view";

// 森びとの一覧(SCR-063)。だれでも開ける(FR-296)。ページを公開している森びとを、日替わりの順に並べる。
// 準備中のページ、管理者が公開停止にしたページ、役割が外れた森びとは、出ない(FR-163、FR-294、FR-301)。
// ページは、求めのたびにサーバーで作る(OPS-001)。
export const metadata: Metadata = { title: "すべての森びと" };

export default function ProducersPage({
  searchParams,
}: PageProps<"/producers">) {
  return (
    <>
      {/* タブは、森びとを読み終える前に出す(Suspense の外に置く) */}
      <SiteTabs current="producers" />
      <Suspense>
        <Producers searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Producers({
  searchParams,
}: Pick<PageProps<"/producers">, "searchParams">) {
  const page = readPage((await searchParams).page);
  if (page === null) {
    redirect(producerListPath());
  }
  const listed = await listPublicProducers({
    limit: PUBLIC_PRODUCERS_PAGE_SIZE,
    offset: (page - 1) * PUBLIC_PRODUCERS_PAGE_SIZE,
  });
  const pageCount = Math.max(
    1,
    Math.ceil(listed.total / PUBLIC_PRODUCERS_PAGE_SIZE),
  );
  if (page > pageCount) {
    // 森びとが減って、開いたページがなくなったときは、最後のページを開き直す。
    redirect(producerListPath(pageCount));
  }
  return (
    <ProducerListView
      producers={listed.producers.map((producer) => ({
        producerId: producer.producerId,
        displayName: producer.displayName,
        offerings: producer.offerings,
        introductionHead: producer.introductionHead,
        photoUrl: producerPhotoUrl(producer.profilePhotoPath),
      }))}
      total={listed.total}
      page={page}
      pageCount={pageCount}
    />
  );
}

// ページの番号を読む。ないときは1ページ目。番号の形でない値と、大きすぎる値は null を返す(1ページ目を開き直す)。
function readPage(value: string | string[] | undefined): number | null {
  if (value === undefined) {
    return 1;
  }
  if (typeof value !== "string" || !/^[1-9][0-9]{0,5}$/.test(value)) {
    return null;
  }
  return Number(value);
}
