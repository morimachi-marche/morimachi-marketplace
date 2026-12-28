import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { requireEnv } from "@/lib/env";
import { requireProducer } from "@/lib/current-producer";
import {
  listOwnProducts,
  OWN_PRODUCTS_PAGE_SIZE,
  SALES_STOP_NOTE_MAX_LENGTH,
  listOwnProductHideReasons,
  listOwnProductNotes,
} from "@/modules/product";

import { ProductListView } from "./product-list-view";
import {
  productListPath,
  productOperationMessage,
  readOwnProductsView,
} from "./state";

export const metadata: Metadata = {
  title: "商品管理",
};

// 商品の一覧(SCR-037)。森びとが、自分の商品の状態を一目で見て、編集する、コピーする、販売を止める・再開する(お客さんへの一言。FR-326)、
// 商品ページをシェアする、非公開にする・公開する、下書きを削除する操作を、ここから行う(FR-033、FR-308、FR-309、FR-313、FR-323、FR-324)。
// 森びとのページを知らせる操作は、ここには置かず、森びとの情報の画面(SCR-039)に置く(この画面は、商品の登録と編集だけにするため)。
// 商品の登録(SCR-038)も、ここから開く。タブで、公開中、非公開(?view=private)、下書き(?view=draft)に分ける(FR-325)。
// 管理者が公開停止にしている商品は、どのタブにも入れず、タブの上に、理由と一緒に示す(FR-180)。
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
  const view = readOwnProductsView(viewParam);
  const { accessToken, producer } = await requireProducer(
    productListPath(page, view),
  );
  const { products, counts, hidden } = await listOwnProducts(
    { accessToken, producerId: producer.producerId },
    page,
    view,
  );
  const total = counts[view];
  const pageCount = Math.max(1, Math.ceil(total / OWN_PRODUCTS_PAGE_SIZE));
  if (page > pageCount) {
    // 非公開にする操作や削除で商品が減り、ページがなくなったときは、最後のページを開く。操作の結果の文は残す。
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
  // 操作した商品の名前。タブを移った商品(非公開にした、公開した)は、このページにないため、名前を添えない。
  const message = productOperationMessage(
    result,
    [...products, ...hidden].find((item) => item.productId === product)?.name ??
      null,
    SALES_STOP_NOTE_MAX_LENGTH,
  );
  // 管理者が公開停止にした商品があるときだけ、その理由を読む(FR-180)。
  const hiddenIds = hidden.map((item) => item.productId);
  const hideReasons =
    hiddenIds.length === 0
      ? {}
      : Object.fromEntries(
          await listOwnProductHideReasons(
            { accessToken, producerId: producer.producerId },
            hiddenIds,
          ),
        );
  // このページに並ぶ商品に届いている、気づいた点を読む(Issue #466)。
  const shownIds = products.map((item) => item.productId);
  const adminNotes = Object.fromEntries(
    (
      await listOwnProductNotes(
        { accessToken, producerId: producer.producerId },
        shownIds,
      )
    ).map((note) => [note.productId, { body: note.body, sentAt: note.sentAt }]),
  );
  // 受け付けが止まっていると、お客さんはどの商品も買えない(FR-034)。商品ごとの札ではなく、ここで原因と直し方を示す。
  const paymentsStopped =
    producer.stripeAccountId === null || !producer.paymentsEnabled;
  return (
    <ProductListView
      products={products}
      hiddenProducts={hidden}
      counts={counts}
      view={view}
      page={page}
      pageCount={pageCount}
      siteUrl={siteUrl}
      message={message}
      paymentsStopped={paymentsStopped}
      hideReasons={hideReasons}
      adminNotes={adminNotes}
    />
  );
}

function pageNumber(value: string | string[] | undefined): number {
  const page = Number(typeof value === "string" ? value : "1");
  return Number.isSafeInteger(page) && page >= 1 ? page : 1;
}
