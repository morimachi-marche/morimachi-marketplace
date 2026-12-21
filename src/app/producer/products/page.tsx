import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { requireEnv } from "@/lib/env";
import { requireProducer } from "@/lib/current-producer";
import { getProducerProfile } from "@/modules/producer";
import {
  listOwnProducts,
  OWN_PRODUCTS_PAGE_SIZE,
  type ProductSummary,
} from "@/modules/product";

import { ProductListView } from "./product-list-view";
import { productListPath } from "./state";

export const metadata: Metadata = {
  title: "商品",
};

// 商品の一覧(SCR-037)。森びとが、自分の商品の状態を一目で見て、直す、コピーする、販売を止める・再開する、
// シェアする操作を、ここから行う(FR-033、FR-308、FR-309、FR-313)。商品の登録(SCR-038)も、ここから開く。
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
  const { page: pageParam, result, product } = await searchParams;
  const page = pageNumber(pageParam);
  const { accessToken, producer } = await requireProducer(
    productListPath(page),
  );
  const [{ products, total }, profile] = await Promise.all([
    listOwnProducts({ accessToken, producerId: producer.producerId }, page),
    getProducerProfile(accessToken, producer.producerId),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / OWN_PRODUCTS_PAGE_SIZE));
  if (page > pageCount) {
    // 商品が減ったあとなどで、ページがなくなったときは、最後のページを開く。
    redirect(productListPath(pageCount));
  }
  const siteUrl = requireEnv("SITE_URL");
  const message = resultMessage(result, product, products);
  // 受け付けが止まっていると、お客さんはどの商品も買えない(FR-034)。商品ごとの札ではなく、ここで原因と直し方を示す。
  const paymentsStopped =
    producer.stripeAccountId === null || !producer.paymentsEnabled;
  return (
    <ProductListView
      products={products}
      total={total}
      page={page}
      pageCount={pageCount}
      siteUrl={siteUrl}
      producerId={producer.producerId}
      displayName={profile?.displayName ?? null}
      message={message}
      paymentsStopped={paymentsStopped}
    />
  );
}

function pageNumber(value: string | string[] | undefined): number {
  const page = Number(typeof value === "string" ? value : "1");
  return Number.isSafeInteger(page) && page >= 1 ? page : 1;
}

// 販売を止めた、再開したあとに示す文。同じページに戻るため、操作した商品は、このページにある。
function resultMessage(
  result: string | string[] | undefined,
  productId: string | string[] | undefined,
  products: ProductSummary[],
): string | null {
  if (result !== "stopped" && result !== "resumed") {
    return null;
  }
  const name = products.find((item) => item.productId === productId)?.name;
  const target = name ? `「${name}」の` : "";
  return result === "stopped"
    ? `${target}販売を止めました。お客さんは、この商品を注文できません。`
    : `${target}販売を再開しました。`;
}
