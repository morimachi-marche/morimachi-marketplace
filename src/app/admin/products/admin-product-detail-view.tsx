import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { Notice } from "@/components/notice";
import { StatusBadge } from "@/components/status-badge";
import { BackLink, TEXT_LINK_CLASS, TextLink } from "@/components/text-link";
import type { ProductHideRecord } from "@/modules/product";

import { producerDetailPath } from "../producers/state";
import {
  adminProductBadge,
  formatAdminDateTime,
} from "./admin-product-list-view";
import {
  ADMIN_PRODUCTS_PATH,
  adminProductHidePath,
  adminProductPreviewPath,
  adminProductUnhidePath,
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

// 商品の詳細(SCR-049)の中身。商品の確認(Issue #466。checkSection に、ページが渡す)と、
// 商品の公開停止(FR-177、FR-183)と、その記録(FR-184、SCR-007)。
// 公開停止にする操作と、解除する操作は、オーナーとスタッフの両方が使える。理由を入れるページを経てから変える。
// 森びとが非公開にした商品と、役割が外れた森びとの商品では、公開停止にする入口を示さない(お客さんに見えていないため)。
// 公開停止のまま森びとが非公開にした商品と、公開停止のまま役割が外れた森びとの商品では、解除する入口を示す。
// 商品の内容は、お客さんと同じ表示で確かめられる(公開停止の間は、お客さんの商品ページを開けないため)。
// ページ(page.tsx)が読んだ値を受け取って示すだけにする(作業環境で、データベースなしに画面を確かめるため)。
export function AdminProductDetailView({
  product,
  records,
  message,
  checkSection,
}: {
  // 「商品の確認」の節(AdminProductCheckSection)。
  checkSection: ReactNode;
  product: AdminProductDetail;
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
              {product.producerName ?? "(表示名は、まだありません)"}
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
          {product.hiddenAt
            ? `公開停止(${formatAdminDateTime(product.hiddenAt)}から)`
            : "公開停止にしていない"}
        </p>
        {product.hiddenAt && product.editedAt ? (
          <Notice kind="info" role="note" className="mt-4">
            森びとが、公開停止のあとに商品を編集しました(
            {formatAdminDateTime(product.editedAt)}
            )。内容を確かめてから、公開停止を解除してください。
          </Notice>
        ) : null}
        {product.hiddenAt ? (
          <p className="mt-4">
            <Link
              href={adminProductUnhidePath(product.productId)}
              className={TEXT_LINK_CLASS}
            >
              公開停止を解除する
            </Link>
          </p>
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
              商品を公開停止にする
            </Link>
          </p>
        )}

        <h3 className="mt-8 font-heading text-price">
          公開停止にした記録と、解除した記録
        </h3>
        {records.length === 0 ? (
          <p className="mt-2">公開停止にした記録はありません。</p>
        ) : (
          <ul className="mt-2 space-y-3">
            {records.map((record) => (
              <li
                key={`${record.changedAt}-${record.action}`}
                className="rounded-card border border-border p-3"
              >
                <p className="font-bold">
                  {record.action === "hidden"
                    ? "公開停止にした"
                    : "公開停止を解除した"}
                </p>
                <p className="mt-1 break-all whitespace-pre-wrap">
                  理由: {record.reason}
                </p>
                <p className="mt-1 text-card">
                  {formatAdminDateTime(record.changedAt)}
                  <br />
                  操作した管理者: {record.changedByEmail ?? "外した管理者"}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
