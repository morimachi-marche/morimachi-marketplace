import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { readSearchKeyword } from "@/lib/search-keyword";
import {
  ADMIN_PRODUCTS_PAGE_SIZE,
  getAdminProduct,
  listAdminProducts,
  listProductOpenHides,
  listNotedProducts,
  listFixReportedProducts,
  listProductReports,
  listReportedProducts,
  listUncheckedProducts,
  productPhotoUrl,
} from "@/modules/product";
import { getProducerProfile, producerNameForAdmin } from "@/modules/producer";

import { adminAccessToken } from "../access-token";
import { producerNameText } from "../producer-identity";
import {
  AdminProductFilteredView,
  AdminProductListView,
} from "./admin-product-list-view";
import {
  adminProductCheckMessage,
  adminProductPath,
  adminProductsPath,
  productIdFromSearchInput,
  readAdminProductsFilter,
} from "./state";

export const metadata: Metadata = {
  title: "商品管理",
  robots: { index: false, follow: false },
};

// 管理者の「商品管理」のページ(SCR-049)。お客さんからの報告で、対応が要る商品(Issue #465)、新しく公開した商品のうち、まだ確認していないものと、気づいた点を伝えた商品(Issue #466)、
// 管理者が公開停止にしている商品を並べ、商品を、名前か、商品ページのアドレスでさがす。
// 森びとの詳細(SCR-048)からは、その森びとの商品だけを並べて開く(?producer=)。
// ダッシュボード(SCR-046)の件数からは、件数に入っている商品だけを並べて開く(?filter=。FR-136)。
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
  const {
    q,
    producer: producerParam,
    page: pageParam,
    result,
    filter: filterParam,
  } = await searchParams;

  // ダッシュボードの件数から開いたときは、その商品だけを読んで並べる。
  const filter = readAdminProductsFilter(filterParam);
  if (filter === "unchecked") {
    return (
      <AdminProductFilteredView
        filter="unchecked"
        unchecked={await listUncheckedProducts(accessToken)}
        photoUrl={productPhotoUrl}
      />
    );
  }
  if (filter === "edited") {
    return (
      <AdminProductFilteredView
        filter="edited"
        noted={await listNotedProducts(accessToken, { onlyEdited: true })}
        photoUrl={productPhotoUrl}
      />
    );
  }
  if (filter === "fix_reported") {
    const reported = await listFixReportedProducts(accessToken);
    return (
      <AdminProductFilteredView
        filter="fix_reported"
        reported={reported}
        hides={Object.fromEntries(
          await listProductOpenHides(
            accessToken,
            reported.products.map((product) => product.productId),
          ),
        )}
        photoUrl={productPhotoUrl}
      />
    );
  }
  if (filter === "reported") {
    return (
      <AdminProductFilteredView
        filter="reported"
        reported={await readReported(accessToken)}
        photoUrl={productPhotoUrl}
      />
    );
  }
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

  const [reported, unchecked, noted, hidden, listed, profile] =
    await Promise.all([
      readReported(accessToken),
      listUncheckedProducts(accessToken),
      listNotedProducts(accessToken),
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
  // 公開停止にしている商品の、解除していない公開停止(1件ごとの日時と理由)。
  const hides = await listProductOpenHides(
    accessToken,
    hidden.products.map((product) => product.productId),
  );
  const pageCount = Math.max(
    1,
    Math.ceil(listed.total / ADMIN_PRODUCTS_PAGE_SIZE),
  );
  if (page > pageCount) {
    redirect(adminProductsPath({ keyword, producerId, page: pageCount }));
  }

  return (
    <AdminProductListView
      reported={reported}
      unchecked={unchecked}
      noted={noted}
      message={adminProductCheckMessage(result)}
      hidden={hidden.products}
      hides={Object.fromEntries(hides)}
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
              name: producerNameText(producerNameForAdmin(profile)),
            }
          : null
      }
      photoUrl={productPhotoUrl}
    />
  );
}

// 対応が要る商品と、その商品の、対応が要る報告(Issue #465)。
async function readReported(accessToken: string) {
  const { products, total } = await listReportedProducts(accessToken);
  const reports = await listProductReports(
    accessToken,
    products.map((product) => product.productId),
    { onlyNeeded: true },
  );
  return { products, total, reports };
}
