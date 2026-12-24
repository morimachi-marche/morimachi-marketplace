import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { readSearchKeyword } from "@/lib/search-keyword";
import {
  getHomeSection,
  HOME_SECTION_HEADING_MAX_LENGTH,
  HOME_SECTION_ITEMS_MAX,
  HOME_SECTION_NOTE_MAX_LENGTH,
  type HomeSectionKind,
} from "@/modules/admin";
import {
  listPublicProducers,
  listPublicProducerSellers,
  producerPhotoUrl,
  searchPublicProducers,
} from "@/modules/producer";
import {
  listPublicProducts,
  productPhotoUrl,
  searchPublicProducts,
} from "@/modules/product";

import { adminAccessToken } from "../../access-token";
import { HOME_SECTION_EDIT_RESULTS } from "../state";
import {
  type Candidate,
  type CandidateSearch,
  HomeSectionEditView,
} from "./home-section-edit-view";

export const metadata: Metadata = {
  title: "セクションの編集",
  robots: { index: false, follow: false },
};

// 追加の候補として、1回に示す件数。これより多いときは、名前で検索して絞る。
const CANDIDATES_SHOWN = 24;

// セクションの編集(Issue #436)。セクションの一覧から開く。見出しと一言を変え、並べる商品か森びとを、名前で検索して追加し、
// 並べ替え、外す。セクションの削除も、ここで行う。2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。
export default function HomeSectionEditPage({
  params,
  searchParams,
}: PageProps<"/admin/home-sections/[sectionId]">) {
  return (
    <main className="mx-auto w-full max-w-form-wide flex-1 px-4 py-8">
      <h1 className="font-heading text-title">セクションの編集</h1>
      {/* ログインの状態は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <HomeSectionEdit params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function HomeSectionEdit({
  params,
  searchParams,
}: PageProps<"/admin/home-sections/[sectionId]">) {
  const accessToken = await adminAccessToken();
  const { sectionId } = await params;
  const found = await getHomeSection(accessToken, sectionId);
  if (found === null) {
    notFound();
  }
  const { section, items } = found;
  const { q, result } = await searchParams;
  const photoUrl =
    section.kind === "product" ? productPhotoUrl : producerPhotoUrl;
  const search = await readCandidates(
    section.kind,
    q,
    new Set(items.map((item) => item.targetId)),
  );
  const message =
    typeof result === "string" &&
    Object.hasOwn(HOME_SECTION_EDIT_RESULTS, result)
      ? HOME_SECTION_EDIT_RESULTS[
          result as keyof typeof HOME_SECTION_EDIT_RESULTS
        ]
      : null;
  return (
    <HomeSectionEditView
      section={section}
      items={items.map((item) => ({
        itemId: item.itemId,
        name: item.name,
        photoUrl: item.photoPath === null ? null : photoUrl(item.photoPath),
        listed: item.listed,
      }))}
      search={search}
      maxItems={HOME_SECTION_ITEMS_MAX}
      headingMax={HOME_SECTION_HEADING_MAX_LENGTH}
      noteMax={HOME_SECTION_NOTE_MAX_LENGTH}
      message={message}
    />
  );
}

// 追加の候補を読む。候補は、商品の一覧か森びとの一覧に出ているものだけである(セクションに足せるのは、一覧に出ているものだけのため)。
// 検索の言葉がないときは、一覧の順(商品は、今買える商品を先に、新しい順。森びとは、日替わりの順)で、最初の24件を示す。
async function readCandidates(
  kind: HomeSectionKind,
  q: string | string[] | undefined,
  addedIds: Set<string>,
): Promise<CandidateSearch> {
  const keyword = readSearchKeyword(q);
  if (keyword.kind === "tooLong" || keyword.kind === "tooManyTerms") {
    return { kind: "invalid", keyword: typeof q === "string" ? q : "" };
  }
  const range = { limit: CANDIDATES_SHOWN };
  let candidates: Candidate[];
  let total: number;
  if (kind === "product") {
    const page =
      keyword.kind === "ok"
        ? await searchPublicProducts({ keyword: keyword.keyword, ...range })
        : await listPublicProducts(range);
    // 同じ名前の商品を見分けられるよう、価格と、森びとの名前を添える。
    const sellers = await listPublicProducerSellers(
      page.products.map((product) => product.producerId),
    );
    candidates = page.products.map((product) => ({
      targetId: product.productId,
      name: product.name,
      detail: [
        `¥${product.price.toLocaleString("ja-JP")}`,
        sellers.get(product.producerId)?.name,
      ]
        .filter(Boolean)
        .join("・"),
      photoUrl: productPhotoUrl(product.photoPath),
      added: addedIds.has(product.productId),
    }));
    total = page.total;
  } else {
    const page =
      keyword.kind === "ok"
        ? await searchPublicProducers({ keyword: keyword.keyword, ...range })
        : await listPublicProducers(range);
    candidates = page.producers.map((producer) => ({
      targetId: producer.producerId,
      name: producer.displayName,
      detail: producer.offerings,
      photoUrl: producerPhotoUrl(producer.profilePhotoPath),
      added: addedIds.has(producer.producerId),
    }));
    total = page.total;
  }
  return keyword.kind === "ok"
    ? { kind: "found", keyword: keyword.keyword, candidates, total }
    : { kind: "default", candidates, total };
}
