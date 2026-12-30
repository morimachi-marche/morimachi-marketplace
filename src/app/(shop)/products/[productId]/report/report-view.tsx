import Link from "next/link";
import type { ReactNode } from "react";

import { buttonClass } from "@/components/button";
import { Notice } from "@/components/notice";
import { BackLink } from "@/components/text-link";
import type { ProductReportRefusal } from "@/modules/product";

import { productPagePath } from "../../paths";
import { PRODUCT_REPORT_REFUSAL_MESSAGES } from "./state";

// 商品の報告のページの中身。ページ(page.tsx)が読んだ値を受け取って示すだけにする
// (作業環境で、データベースなしに画面を確かめるため)。
// 報告は、商品の森びとに届く。だれが報告したかは、森びとに伝わらず、返事も届かないことを、送る前に示す。
export function ProductReportView({
  product,
  refusal,
  children,
}: {
  product: { productId: string; name: string; sellerName: string | null };
  // 報告できない理由。報告できるときは null。
  refusal: ProductReportRefusal | null;
  // フォーム。
  children: ReactNode;
}) {
  return (
    <>
      <p>
        <BackLink href={productPagePath(product.productId)}>
          商品ページに戻る
        </BackLink>
      </p>
      <h1 className="mt-4 font-heading text-title">この商品について報告する</h1>
      <p className="mt-4 font-bold break-words">{product.name}</p>
      <p className="text-note break-words text-text-muted">
        {product.sellerName ?? "森びと"}
      </p>
      {refusal ? (
        <Notice kind="info" role="note" className="mt-6">
          {PRODUCT_REPORT_REFUSAL_MESSAGES[refusal]}
        </Notice>
      ) : (
        <>
          <Notice kind="info" role="note" className="mt-6">
            <p>
              報告は、この商品の森びとに届きます。あなたの名前とメールアドレスは、森びとに伝わりません。
            </p>
            <p className="mt-2">
              返事は届きません。内容に、名前や連絡先を書かないでください。
            </p>
          </Notice>
          {children}
        </>
      )}
    </>
  );
}

// 報告を受け付けたことを示す。
export function ProductReportedView({ productId }: { productId: string }) {
  return (
    <>
      <h1 className="font-heading text-title">報告を受け付けました</h1>
      <p role="status" className="mt-6">
        この商品の森びとに届けました。ご協力ありがとうございます。
      </p>
      <p className="mt-2 text-note text-text-muted">
        この報告への返事は、届きません。
      </p>
      <p className="mt-8">
        <Link
          href={productPagePath(productId)}
          className={buttonClass({ variant: "outline", fullWidth: true })}
        >
          商品ページに戻る
        </Link>
      </p>
    </>
  );
}
