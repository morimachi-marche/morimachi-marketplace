import type { ReactNode } from "react";

import { BackLink } from "@/components/text-link";
import {
  type AdminProduct,
  getAdminProduct,
  productPhotoUrl,
} from "@/modules/product";
import { getProducerDetail, getProducerProfile } from "@/modules/producer";

import { adminAccessToken } from "../../access-token";
import type { AdminProductDetail } from "../admin-product-detail-view";
import {
  ADMIN_PRODUCTS_PATH,
  adminProductPath,
  PRODUCT_HIDE_MESSAGES,
} from "../state";

// 商品の詳細と、理由を入れるページ(公開停止にする、解除する)と、内容を確かめるページで使う読み取りと表示。
export type AdminProductTarget = {
  accessToken: string;
  admin: AdminProduct;
  detail: AdminProductDetail;
};

// 商品と、その森びとを読む。2段階目を終えた管理者だけが読める(AUTH-008、AUTH-013)。
// 記録にない商品と、下書きのときは、null を返す。
export async function readAdminProductTarget(
  productId: string,
): Promise<AdminProductTarget | null> {
  const accessToken = await adminAccessToken();
  const admin = await getAdminProduct(accessToken, productId);
  if (!admin) {
    return null;
  }
  const { product } = admin;
  const [producer, profile] = await Promise.all([
    getProducerDetail(accessToken, product.producerId),
    getProducerProfile(accessToken, product.producerId),
  ]);
  return {
    accessToken,
    admin,
    detail: {
      productId: product.productId,
      name: product.name,
      photoUrl: productPhotoUrl(product.photoPath),
      status: admin.status,
      salesStopped: product.state === "stopped",
      // 販売停止中の商品では、在庫の数を読まない(null)。札は、販売停止中を先に示すため、0 でない値を入れる。
      stock: product.stock ?? 1,
      hiddenAt: admin.hiddenAt,
      editedAt:
        admin.hiddenAt !== null &&
        new Date(admin.updatedAt) > new Date(admin.hiddenAt)
          ? admin.updatedAt
          : null,
      producerId: product.producerId,
      producerName:
        profile?.displayName ?? profile?.legalNotice?.sellerName ?? null,
      // 森びとの行は、商品が指すため、ないことは起きない。起きたときは、役割が外れたものとして扱う(公開停止にする入口を出さない)。
      producerRemoved: producer === null || producer.removedAt !== null,
    },
  };
}

// 記録にない商品は、このページの中に、見つからないと示す(森びとの詳細のページと同じ形)。
export function TargetNotFound() {
  return (
    <>
      <p role="alert" className="mt-6">
        {PRODUCT_HIDE_MESSAGES.not_found}
      </p>
      <p className="mt-4">
        <BackLink href={ADMIN_PRODUCTS_PATH}>商品の一覧に戻る</BackLink>
      </p>
    </>
  );
}

// 操作できない状態のときの文と、詳細へ戻るリンク。
export function TargetUnavailable({
  productId,
  children,
}: {
  productId: string;
  children: ReactNode;
}) {
  return (
    <>
      <p role="alert" className="mt-6">
        {children}
      </p>
      <p className="mt-6">
        <BackLink href={adminProductPath(productId)}>商品の詳細に戻る</BackLink>
      </p>
    </>
  );
}
