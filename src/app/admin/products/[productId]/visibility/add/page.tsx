import type { Metadata } from "next";
import { Suspense } from "react";

import {
  listProductOpenHides,
  PRODUCT_HIDE_REASON_MAX_LENGTH,
} from "@/modules/product";

import { ADMIN_PRODUCT_RESULTS, PRODUCT_HIDE_MESSAGES } from "../../../state";
import {
  readAdminProductTarget,
  TargetNotFound,
  TargetUnavailable,
} from "../../target";
import { AddHideConfirmation } from "../confirmation-view";

export const metadata: Metadata = {
  title: "公開停止を追加する",
  robots: { index: false, follow: false },
};

// 公開停止の商品に、別の理由の公開停止を追加する前の、理由を入れるページ(SCR-049 の操作。FR-177。Issue #492)。
// 公開停止は、問題1件ごとの記録である。公開停止の商品に、別の問題が見つかったときに、解除せずに追加する。
// 開いただけでは、何も変えない。追加するのは、送り元を確かめる Server Actions で受ける(AUTH-002)。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。オーナーとスタッフの両方が使える。
export default function ProductAddHidePage({
  params,
}: PageProps<"/admin/products/[productId]/visibility/add">) {
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      <h1 className="font-heading text-title">公開停止を追加する</h1>
      {/* セッションは、リクエストのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <Confirmation params={params} />
      </Suspense>
    </main>
  );
}

async function Confirmation({
  params,
}: Pick<PageProps<"/admin/products/[productId]/visibility/add">, "params">) {
  const { productId } = await params;
  const target = await readAdminProductTarget(productId);
  if (!target) {
    return <TargetNotFound />;
  }
  const { detail } = target;
  const hides = detail.hiddenAt
    ? ((await listProductOpenHides(target.accessToken, [detail.productId])).get(
        detail.productId,
      ) ?? [])
    : [];
  if (hides.length === 0) {
    return (
      <TargetUnavailable productId={detail.productId}>
        {ADMIN_PRODUCT_RESULTS.not_hidden}
      </TargetUnavailable>
    );
  }
  // 公開停止にできる条件は、追加するときも同じである(データベースの関数と同じ条件)。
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
    <AddHideConfirmation
      detail={detail}
      openCount={hides.length}
      maxLength={PRODUCT_HIDE_REASON_MAX_LENGTH}
    />
  );
}
