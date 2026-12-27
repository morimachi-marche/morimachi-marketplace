import type { Metadata } from "next";
import { Suspense } from "react";

import { listProductHideRecords } from "@/modules/product";

import { AdminProductDetailView } from "../admin-product-detail-view";
import { ADMIN_PRODUCT_RESULTS } from "../state";
import { readAdminProductTarget, TargetNotFound } from "./target";

export const metadata: Metadata = {
  title: "商品の詳細",
  robots: { index: false, follow: false },
};

// 商品の詳細(SCR-049)。管理者が、商品を公開停止にし、公開停止を解除するページへ進め(FR-177、FR-183)、その記録を示す(FR-184、SCR-007)。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。役割が外れた森びとの商品も開ける(公開停止のまま残った商品を解除するため)。
export default function AdminProductPage({
  params,
  searchParams,
}: PageProps<"/admin/products/[productId]">) {
  return (
    <main className="mx-auto w-full max-w-form-wide flex-1 px-4 py-8">
      {/* ログインの状態は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <Detail params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Detail({
  params,
  searchParams,
}: Pick<PageProps<"/admin/products/[productId]">, "params" | "searchParams">) {
  const { productId } = await params;
  const target = await readAdminProductTarget(productId);
  if (!target) {
    return (
      <>
        <h1 className="font-heading text-title">商品の詳細</h1>
        <TargetNotFound />
      </>
    );
  }
  const records = await listProductHideRecords(
    target.accessToken,
    target.detail.productId,
  );
  const { result } = await searchParams;
  const message =
    typeof result === "string" && Object.hasOwn(ADMIN_PRODUCT_RESULTS, result)
      ? ADMIN_PRODUCT_RESULTS[result as keyof typeof ADMIN_PRODUCT_RESULTS]
      : null;
  return (
    <AdminProductDetailView
      product={target.detail}
      records={records}
      message={message}
    />
  );
}
