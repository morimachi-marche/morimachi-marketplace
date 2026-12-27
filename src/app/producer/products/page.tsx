import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { requireEnv } from "@/lib/env";
import { requireProducer } from "@/lib/current-producer";
import {
  getProducerPage,
  getProducerProfile,
  producerPageState,
} from "@/modules/producer";
import {
  listOwnProducts,
  OWN_PRODUCTS_PAGE_SIZE,
  type OwnProductsView,
  type ProductSummary,
  SALES_STOP_NOTE_MAX_LENGTH,
  listOwnProductHideReasons,
} from "@/modules/product";

import { ProductListView } from "./product-list-view";
import { productListPath } from "./state";

export const metadata: Metadata = {
  title: "商品",
};

// 商品の一覧(SCR-037)。森びとが、自分の商品の状態を一目で見て、直す、コピーする、販売を止める・再開する(お客さんへの一言。FR-326)、
// シェアする、保管する、下書きを削除する操作を、ここから行う(FR-033、FR-308、FR-309、FR-313、FR-323、FR-324)。
// 商品の登録(SCR-038)も、ここから開く。ふだんは下書きと公開した商品を並べ、切り替えで保管中の商品だけを並べる(?view=archived)。
// 1ページに OWN_PRODUCTS_PAGE_SIZE 件を並べ、それより多いときだけ、ページ送りを示す。読むのも、そのページの分だけにする。
export default function ProductListPage({
  searchParams,
}: PageProps<"/producer/products">) {
  return (
    <main className="mx-auto w-full max-w-form-wide flex-1 px-4 py-8">
      {/* ログインの状態と森びとの役割は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <ProductList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ProductList({
  searchParams,
}: Pick<PageProps<"/producer/products">, "searchParams">) {
  const {
    page: pageParam,
    view: viewParam,
    result,
    product,
  } = await searchParams;
  const page = pageNumber(pageParam);
  const view: OwnProductsView =
    viewParam === "archived" ? "archived" : "active";
  const { accessToken, producer } = await requireProducer(
    productListPath(page, view),
  );
  const [{ products, counts }, profile, producerPage] = await Promise.all([
    listOwnProducts(
      { accessToken, producerId: producer.producerId },
      page,
      view,
    ),
    getProducerProfile(accessToken, producer.producerId),
    getProducerPage(accessToken, producer.producerId),
  ]);
  const total = counts[view];
  const pageCount = Math.max(1, Math.ceil(total / OWN_PRODUCTS_PAGE_SIZE));
  if (page > pageCount) {
    // 保管や削除で商品が減り、ページがなくなったときは、最後のページを開く。操作の結果の文は残す。
    const extra: Record<string, string> = {};
    if (typeof result === "string") {
      extra.result = result;
    }
    if (typeof product === "string") {
      extra.product = product;
    }
    redirect(productListPath(pageCount, view, extra));
  }
  const siteUrl = requireEnv("SITE_URL");
  const message = resultMessage(result, product, products);
  // 管理者が公開停止にした商品があるときだけ、その理由を読む(FR-180)。
  const hiddenIds = products
    .filter((item) => item.hiddenAt !== null)
    .map((item) => item.productId);
  const hideReasons =
    hiddenIds.length === 0
      ? {}
      : Object.fromEntries(
          await listOwnProductHideReasons(
            { accessToken, producerId: producer.producerId },
            hiddenIds,
          ),
        );
  // 受け付けが止まっていると、お客さんはどの商品も買えない(FR-034)。商品ごとの札ではなく、ここで原因と直し方を示す。
  const paymentsStopped =
    producer.stripeAccountId === null || !producer.paymentsEnabled;
  return (
    <ProductListView
      products={products}
      counts={counts}
      view={view}
      page={page}
      pageCount={pageCount}
      siteUrl={siteUrl}
      producerId={producer.producerId}
      displayName={profile?.displayName ?? null}
      pageState={
        producerPage === null ? "preparing" : producerPageState(producerPage)
      }
      message={message}
      paymentsStopped={paymentsStopped}
      hideReasons={hideReasons}
    />
  );
}

function pageNumber(value: string | string[] | undefined): number {
  const page = Number(typeof value === "string" ? value : "1");
  return Number.isSafeInteger(page) && page >= 1 ? page : 1;
}

// 操作のあとに示す文。
function resultMessage(
  result: string | string[] | undefined,
  productId: string | string[] | undefined,
  products: ProductSummary[],
): string | null {
  // 保管、保管の解除、削除をした商品は、今の表示から外れるため、商品の名前を添えない。
  switch (result) {
    case "archived":
      return "商品を保管中に移しました。お客さんには表示されません。「保管中」から、保管を解除できます。";
    case "restored":
      return "保管を解除しました。商品は販売停止中です。内容を確認してから、販売を再開してください。";
    case "deleted":
      return "下書きを削除しました。";
  }
  // 販売を止めた、再開した、一言を直した商品は、同じページに残るため、このページにある。
  const name = products.find((item) => item.productId === productId)?.name;
  const target = name ? `「${name}」の` : "";
  switch (result) {
    case "stopped":
      return `${target}販売を止めました。お客さんは、この商品を注文できません。`;
    case "resumed":
      return `${target}販売を再開しました。`;
    case "note_saved":
      return `${target}お客さんへの一言を保存しました。`;
    case "note_not_stopped":
      return `${name ? `「${name}」は` : "この商品は"}販売中です。一言は、販売を止めるときに書いてください。保存していません。`;
    case "note_invalid":
      return `お客さんへの一言は、${SALES_STOP_NOTE_MAX_LENGTH}文字までの1行で入れてください。保存していません。`;
    default:
      return null;
  }
}
