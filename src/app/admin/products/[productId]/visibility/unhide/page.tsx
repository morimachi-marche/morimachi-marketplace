import type { Metadata } from "next";
import { Suspense } from "react";

import {
  listProductOpenHides,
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
  title: "公開停止を解除する",
  robots: { index: false, follow: false },
};

// 商品の公開停止を1件、解除する前の、理由を入れるページ(SCR-049 の操作。FR-183、FR-221)。
// 解除する公開停止は、アドレスの ?hide= で受け取る(商品の詳細の、1件ごとの入口から開く)。
// どの公開停止を解除するのか(日時と理由)と、解除すると何が起きるか(ほかの公開停止が残るときは、表示に戻らないこと)を示し、
// 理由を入れてから解除する。示した記録の id を、フォームで送る(Issue #490、Issue #492)。
// 開いただけでは、何も変えない。解除するのは、送り元を確かめる Server Actions で受ける(AUTH-002)。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。オーナーとスタッフの両方が使える。
export default function ProductUnhidePage({
  params,
  searchParams,
}: PageProps<"/admin/products/[productId]/visibility/unhide">) {
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      <h1 className="font-heading text-title">公開停止を解除する</h1>
      {/* セッションは、リクエストのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <Confirmation params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Confirmation({
  params,
  searchParams,
}: Pick<
  PageProps<"/admin/products/[productId]/visibility/unhide">,
  "params" | "searchParams"
>) {
  const { productId } = await params;
  const { hide: hideRecordId } = await searchParams;
  const target = await readAdminProductTarget(productId);
  if (!target) {
    return <TargetNotFound />;
  }
  const { detail } = target;
  // 解除していない公開停止(理由、日時、記録の id)。公開停止でない商品では、空である。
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
  // アドレスの公開停止が、解除していない公開停止にないとき(すでに解除された、アドレスが違う)は、解除のフォームを出さない。
  const hide = hides.find((item) => item.recordId === hideRecordId);
  if (!hide) {
    return (
      <TargetUnavailable productId={detail.productId}>
        {ADMIN_PRODUCT_RESULTS.already_unhidden}
      </TargetUnavailable>
    );
  }
  return (
    <UnhideConfirmation
      detail={detail}
      hide={hide}
      remaining={hides.length - 1}
      maxLength={PRODUCT_HIDE_REASON_MAX_LENGTH}
    />
  );
}
