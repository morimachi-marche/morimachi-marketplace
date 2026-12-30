import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { Notice } from "@/components/notice";
import { StatusBadge } from "@/components/status-badge";
import { BackLink, TEXT_LINK_CLASS, TextLink } from "@/components/text-link";
import type { ProductHideRecord } from "@/modules/product";

import { formatAdminDateTime } from "../date-time";
import { producerNameText } from "../producer-identity";
import { producerDetailPath } from "../producers/state";
import { HideRecordList, type OpenHide, OpenHideList } from "../shown-hide";
import { adminProductBadge } from "./admin-product-list-view";
import {
  ADMIN_PRODUCTS_PATH,
  adminProductAddHidePath,
  adminProductHidePath,
  adminProductPreviewPath,
  adminProductUnhidePath,
  adminProductUnresolvedPath,
  PRODUCT_HIDE_MESSAGES,
} from "./state";

// 管理者の画面に示す、商品の1件。
export type AdminProductDetail = {
  productId: string;
  name: string;
  photoUrl: string;
  status: "published" | "archived";
  salesStopped: boolean;
  stock: number;
  hiddenAt: string | null;
  // 公開停止にしたあとに、森びとが商品を変えた日時。変えていないときは null。
  editedAt: string | null;
  producerId: string;
  producerName: string | null;
  producerRemoved: boolean;
};

// 商品の詳細(SCR-049)の中身。お客さんからの報告(Issue #465。reportSection に、ページが渡す)、
// 商品の確認(Issue #466。checkSection に、ページが渡す)と、
// 商品の公開停止(FR-177、FR-183)と、その記録(FR-184、SCR-007)。
// 公開停止は、問題1件ごとの記録で、1つの商品が、同時に複数持てる(Issue #492)。解除していない公開停止を、1件ずつ、
// 日時と理由とともに示し、1件ごとに、解除の手続きへの入口を置く。公開停止の商品には、別の理由の公開停止を追加できる。
// 公開停止にする操作、追加する操作、解除する操作は、オーナーとスタッフの両方が使える。理由を入れるページを経てから変える。
// 森びとが非公開にした商品と、役割が外れた森びとの商品では、公開停止にする入口を示さない(お客さんに見えていないため)。
// 公開停止のまま森びとが非公開にした商品では、追加する入口を示す(解除したあとに、森びとが公開に戻せるため)。
// 公開停止のまま森びとが非公開にした商品と、公開停止のまま役割が外れた森びとの商品でも、解除する入口は示す。
// 商品の内容は、お客さんと同じ表示で確かめられる(公開停止の間は、お客さんの商品ページを開けないため)。
// ページ(page.tsx)が読んだ値を受け取って示すだけにする(作業環境で、データベースなしに画面を確かめるため)。
export function AdminProductDetailView({
  product,
  hides,
  records,
  message,
  reportSection,
  checkSection,
}: {
  // 「この商品への報告」の節(AdminProductReportSection)。
  reportSection: ReactNode;
  // 「商品の確認」の節(AdminProductCheckSection)。
  checkSection: ReactNode;
  product: AdminProductDetail;
  // 解除していない公開停止(公開停止にした順)。公開停止でない商品では、空である。
  hides: OpenHide[];
  // 公開停止の記録(新しい順)。
  records: ProductHideRecord[];
  // 操作のあとに示す文。
  message: string | null;
}) {
  const badge = adminProductBadge(product);
  return (
    <>
      <h1 className="font-heading text-title">商品の詳細</h1>
      <p className="mt-4">
        <BackLink href={ADMIN_PRODUCTS_PATH}>商品管理に戻る</BackLink>
      </p>
      {message ? (
        <p
          role="status"
          className="mt-6 rounded-input border border-brand bg-brand-surface p-3"
        >
          {message}
        </p>
      ) : null}

      <div className="mt-6 flex items-center gap-3">
        <div className="relative aspect-photo w-18 shrink-0 overflow-hidden rounded-input bg-photo">
          <Image
            src={product.photoUrl}
            alt=""
            fill
            sizes="72px"
            className="object-cover"
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="text-body font-bold break-words">{product.name}</p>
          <div>
            <StatusBadge kind={badge.kind}>{badge.label}</StatusBadge>
          </div>
        </div>
      </div>
      <dl className="mt-4 space-y-3">
        <div>
          <dt className="text-note text-text-muted">森びと</dt>
          <dd className="break-words">
            <Link
              href={producerDetailPath(product.producerId)}
              className={TEXT_LINK_CLASS}
            >
              {producerNameText(product.producerName)}
            </Link>
          </dd>
        </div>
      </dl>
      <p className="mt-4">
        <Link
          href={adminProductPreviewPath(product.productId)}
          className={TEXT_LINK_CLASS}
        >
          商品の内容を確かめる
        </Link>
      </p>

      {reportSection}

      {checkSection}

      <section aria-labelledby="product-visibility-heading" className="mt-10">
        <h2
          id="product-visibility-heading"
          className="font-heading text-heading"
        >
          商品の公開停止
        </h2>
        <p className="mt-4">
          公開停止にする基準は、
          <TextLink href="/producer-terms">利用規約(販売者向け)</TextLink>
          のとおりです。公開停止の間、お客さんには表示されず、新しい注文は受け付けません。すでにある注文は、変わりません。
        </p>
        <p className="mt-4">
          今の状態:{" "}
          {hides.length > 0
            ? `公開停止(解除していないものが${hides.length.toLocaleString("ja-JP")}件)`
            : "公開停止にしていない"}
        </p>
        {hides.length > 0 && product.editedAt ? (
          <Notice kind="info" role="note" className="mt-4">
            森びとが、公開停止のあとに商品を編集しました(
            {formatAdminDateTime(product.editedAt)}
            )。内容を確かめてから、公開停止を解除してください。
          </Notice>
        ) : null}
        {hides.length > 0 ? (
          <>
            <OpenHideList
              hides={hides}
              afterAll={
                product.producerRemoved
                  ? "すべて解除しても、森びとの役割が外れているため、商品は、お客さんに表示されません。"
                  : product.status === "archived"
                    ? "すべて解除しても、森びとが非公開にしているため、商品は、お客さんに表示されません。"
                    : "すべて解除すると、商品が、お客さんに表示されます。"
              }
              unhidePath={(recordId) =>
                adminProductUnhidePath(product.productId, recordId)
              }
              unresolvedPath={(recordId) =>
                adminProductUnresolvedPath(product.productId, recordId)
              }
            />
            {!product.producerRemoved ? (
              <p className="mt-6">
                別の問題が見つかったとき:{" "}
                <Link
                  href={adminProductAddHidePath(product.productId)}
                  className={TEXT_LINK_CLASS}
                >
                  公開停止を追加する手続きに進む
                </Link>
              </p>
            ) : null}
          </>
        ) : product.producerRemoved ? (
          <p className="mt-4 text-note text-text-muted">
            {PRODUCT_HIDE_MESSAGES.removed}
          </p>
        ) : product.status === "archived" ? (
          <p className="mt-4 text-note text-text-muted">
            {PRODUCT_HIDE_MESSAGES.archived}
          </p>
        ) : (
          <p className="mt-4">
            <Link
              href={adminProductHidePath(product.productId)}
              className={TEXT_LINK_CLASS}
            >
              公開停止にする手続きに進む
            </Link>
          </p>
        )}

        <HideRecordList records={records} />
      </section>
    </>
  );
}
