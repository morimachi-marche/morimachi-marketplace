import type { Metadata } from "next";
import { Suspense } from "react";

import {
  getProductHide,
  PRODUCT_HIDE_REASON_MAX_LENGTH,
} from "@/modules/product";

import { ADMIN_PRODUCT_RESULTS } from "../../../state";
import {
  readAdminProductTarget,
  TargetNotFound,
  TargetUnavailable,
} from "../../target";
import { UnhideConfirmation } from "../confirmation-view";

export const metadata: Metadata = {
  title: "商品の公開停止を解除する",
  robots: { index: false, follow: false },
};

// 商品の公開停止を解除する前の、理由を入れるページ(SCR-049 の操作。FR-183、FR-221)。
// 解除すると、お客さんに商品が見えるようになるため、何が起きるかを示し、理由を入れてから解除する。
// どの公開停止を解除するのか(日時と理由)を示し、その記録の id を、フォームで送る(Issue #490)。
// 開いただけでは、何も変えない。解除するのは、送り元を確かめる Server Actions で受ける(AUTH-002)。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。オーナーとスタッフの両方が使える。
export default function ProductUnhidePage({
  params,
}: PageProps<"/admin/products/[productId]/visibility/unhide">) {
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      <h1 className="font-heading text-title">商品の公開停止を解除する</h1>
      {/* セッションは、リクエストのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <Confirmation params={params} />
      </Suspense>
    </main>
  );
}

async function Confirmation({
  params,
}: Pick<PageProps<"/admin/products/[productId]/visibility/unhide">, "params">) {
  const { productId } = await params;
  const target = await readAdminProductTarget(productId);
  if (!target) {
    return <TargetNotFound />;
  }
  const { detail } = target;
  // 今の公開停止(理由、日時、記録の id)。公開停止でない商品では、null である。
  const hide = detail.hiddenAt
    ? await getProductHide(target.accessToken, detail.productId)
    : null;
  if (!hide) {
    return (
      <TargetUnavailable productId={detail.productId}>
        {ADMIN_PRODUCT_RESULTS.not_hidden}
      </TargetUnavailable>
    );
  }
  return (
    <UnhideConfirmation
      detail={detail}
      hide={hide}
      maxLength={PRODUCT_HIDE_REASON_MAX_LENGTH}
    />
  );
}
