import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { requireLoggedInMember } from "@/lib/current-member";
import { listPublicProducerSellers } from "@/modules/producer";
import {
  checkProductReport,
  getPublicProduct,
  PRODUCT_REPORT_KIND_LABELS,
  PRODUCT_REPORT_TEXT_MAX_LENGTH,
} from "@/modules/product";

import { productReportPath } from "../../paths";
import { ReportForm } from "./report-form";
import { ProductReportedView, ProductReportView } from "./report-view";

export const metadata: Metadata = {
  title: "この商品について報告する",
  robots: { index: false, follow: false },
};

// 報告の種類と、その例。種類の名前は、森びとの画面と管理者の画面と同じである。
const KINDS = [
  {
    value: "display",
    label: PRODUCT_REPORT_KIND_LABELS.display,
    description: "価格、内容量、写真、説明などが、事実と違う",
  },
  {
    value: "safety",
    label: PRODUCT_REPORT_KIND_LABELS.safety,
    description: "アレルギーの表示、期限、保存の方法など",
  },
  { value: "other", label: PRODUCT_REPORT_KIND_LABELS.other },
];

// 商品の報告のページ(Issue #465)。商品ページ(SCR-009)の下のリンクから開く。ログインした会員だけが使える。
// ログインしていない人には、ログインを求め、ログインのあとに、このページに戻す。
// お客さんに表示されていない商品では、商品ページと同じく、見つからないことを示す。
export default function ProductReportPage({
  params,
  searchParams,
}: PageProps<"/products/[productId]/report">) {
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      {/* ログインの状態は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <Report params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Report({
  params,
  searchParams,
}: Pick<PageProps<"/products/[productId]/report">, "params" | "searchParams">) {
  const { productId } = await params;
  const path = productReportPath(productId);
  const { accessToken } = await requireLoggedInMember(path);
  const [product, check] = await Promise.all([
    getPublicProduct(productId),
    checkProductReport(accessToken, productId),
  ]);
  if (!product || check === "not_found") {
    notFound();
  }
  if (check === "not_signed_in") {
    redirect(path);
  }
  // 送ったあとの結果。まだ答えのない報告があるときだけ示す(アドレスを直接開いたときに、受け付けたように見せないため)。
  const { result } = await searchParams;
  if (result === "reported" && check === "already_reported") {
    return <ProductReportedView productId={product.productId} />;
  }
  const sellers = await listPublicProducerSellers([product.producerId]);
  return (
    <ProductReportView
      product={{
        productId: product.productId,
        name: product.name,
        sellerName: sellers.get(product.producerId)?.name ?? null,
      }}
      refusal={check === "can_report" ? null : check}
    >
      <ReportForm
        productId={product.productId}
        kinds={KINDS}
        maxLength={PRODUCT_REPORT_TEXT_MAX_LENGTH}
      />
    </ProductReportView>
  );
}
