import type { Metadata } from "next";
import { Suspense } from "react";

import { PRODUCT_HIDE_REASON_MAX_LENGTH } from "@/modules/product";

import { ADMIN_PRODUCT_RESULTS, PRODUCT_HIDE_MESSAGES } from "../../../state";
import {
  readAdminProductTarget,
  TargetNotFound,
  TargetUnavailable,
} from "../../target";
import { HideConfirmation } from "../confirmation-view";

export const metadata: Metadata = {
  title: "商品を公開停止にする",
  robots: { index: false, follow: false },
};

// 商品を公開停止にする前の、理由を入れるページ(SCR-049 の操作。FR-177)。
// 公開停止にすると、お客さんに商品が見えなくなり、森びとに理由が伝わるため、何が起きるかを示し、理由を入れてから公開停止にする。
// 開いただけでは、何も変えない。公開停止にするのは、送り元を確かめる Server Actions で受ける(AUTH-002)。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。オーナーとスタッフの両方が使える。
export default function ProductHidePage({
  params,
}: PageProps<"/admin/products/[productId]/visibility/hide">) {
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      <h1 className="font-heading text-title">商品を公開停止にする</h1>
      {/* セッションは、リクエストのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <Confirmation params={params} />
      </Suspense>
    </main>
  );
}

async function Confirmation({
  params,
}: Pick<PageProps<"/admin/products/[productId]/visibility/hide">, "params">) {
  const { productId } = await params;
  const target = await readAdminProductTarget(productId);
  if (!target) {
    return <TargetNotFound />;
  }
  const { detail } = target;
  if (detail.hiddenAt) {
    return (
      <TargetUnavailable productId={detail.productId}>
        {ADMIN_PRODUCT_RESULTS.already_hidden}
      </TargetUnavailable>
    );
  }
  if (detail.producerRemoved) {
    return (
      <TargetUnavailable productId={detail.productId}>
        {PRODUCT_HIDE_MESSAGES.removed}
      </TargetUnavailable>
    );
  }
  if (detail.status === "archived") {
    return (
      <TargetUnavailable productId={detail.productId}>
        {PRODUCT_HIDE_MESSAGES.archived}
      </TargetUnavailable>
    );
  }

  return (
    <HideConfirmation
      detail={detail}
      maxLength={PRODUCT_HIDE_REASON_MAX_LENGTH}
    />
  );
}
