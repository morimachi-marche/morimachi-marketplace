import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { readSearchKeyword } from "@/lib/search-keyword";
import {
  ADMIN_PRODUCTS_PAGE_SIZE,
  getAdminProduct,
  listAdminProducts,
  productPhotoUrl,
} from "@/modules/product";
import { getProducerProfile } from "@/modules/producer";

import { adminAccessToken } from "../access-token";
import { AdminProductListView } from "./admin-product-list-view";
import {
  adminProductPath,
  adminProductsPath,
  productIdFromSearchInput,
} from "./state";

export const metadata: Metadata = {
  title: "商品管理",
  robots: { index: false, follow: false },
};

// 管理者の「商品」のページ(SCR-049)。管理者が公開停止にしている商品を並べ、商品を、名前か、商品ページのアドレスでさがす。
// 森びとの詳細(SCR-048)からは、その森びとの商品だけを並べて開く(?producer=)。
// 開いただけでは、何も変えない。2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。
export default function AdminProductsPage({
  searchParams,
}: PageProps<"/admin/products">) {
  return (
    <main className="mx-auto w-full max-w-form-wide flex-1 px-4 py-8">
      {/* ログインの状態は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <Products searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function Products({
  searchParams,
}: Pick<PageProps<"/admin/products">, "searchParams">) {
  const accessToken = await adminAccessToken();
  const { q, producer: producerParam, page: pageParam } = await searchParams;
  const producerId =
    typeof producerParam === "string" && UUID_PATTERN.test(producerParam)
      ? producerParam
      : undefined;

  // 商品ページのアドレスか、商品の id を貼ったときは、その商品の詳細を開く。読めない商品(下書き、記録にない)のときは、
  // 下の検索に進み、見つからないと示す。
  const pastedId = typeof q === "string" ? productIdFromSearchInput(q) : null;
  if (pastedId && (await getAdminProduct(accessToken, pastedId))) {
    redirect(adminProductPath(pastedId));
  }

  const read = readSearchKeyword(q);
  const keyword = read.kind === "ok" ? read.keyword : "";
  const keywordError =
    read.kind === "tooLong"
      ? "言葉が長すぎます。50文字までにしてください。"
      : read.kind === "tooManyTerms"
        ? "言葉が多すぎます。5つまでにしてください。"
        : null;
  const pageNumber = Number(typeof pageParam === "string" ? pageParam : "1");
  const page =
    Number.isSafeInteger(pageNumber) && pageNumber >= 1 ? pageNumber : 1;

  const [hidden, listed, profile] = await Promise.all([
    listAdminProducts(accessToken, { onlyHidden: true, page: 1 }),
    // 商品の並びは、言葉を入れてさがしたときと、森びとの詳細から移ってきたときだけ読む。
    keywordError || (!keyword && !producerId)
      ? { products: [], total: 0 }
      : listAdminProducts(accessToken, {
          onlyHidden: false,
          producerId,
          keyword: keyword || undefined,
          page,
        }),
    producerId ? getProducerProfile(accessToken, producerId) : null,
  ]);
  const pageCount = Math.max(
    1,
    Math.ceil(listed.total / ADMIN_PRODUCTS_PAGE_SIZE),
  );
  if (page > pageCount) {
    redirect(adminProductsPath({ keyword, producerId, page: pageCount }));
  }

  return (
    <AdminProductListView
      hidden={hidden.products}
      products={listed.products}
      total={listed.total}
      page={page}
      pageCount={pageCount}
      // 言葉が長すぎるときなどは、入れた文字を欄に残す。
      keyword={keyword || (typeof q === "string" ? q.trim() : "")}
      keywordError={keywordError}
      producer={
        producerId
          ? {
              id: producerId,
              name:
                profile?.displayName ??
                profile?.legalNotice?.sellerName ??
                "(表示名は、まだありません)",
            }
          : null
      }
      photoUrl={productPhotoUrl}
    />
  );
}
