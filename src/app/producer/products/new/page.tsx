import type { Metadata } from "next";
import { Suspense } from "react";

import { requireProducer } from "@/lib/current-producer";
import { getOwnApplicationFeePercent } from "@/modules/producer";

import { ProducerNav } from "../../producer-nav";
import { newProductInput, productFormLimits } from "../form-values";
import { ProductForm } from "../product-form";
import { PRODUCT_NEW_PATH } from "../state";

export const metadata: Metadata = {
  title: "商品を登録する",
};

// 商品の登録(SCR-038)。新しい商品を、下書きに保存するか、公開する(FR-311、FR-312)。
export default function NewProductPage() {
  return (
    <main className="mx-auto w-full max-w-form-wide flex-1 px-4 py-8">
      {/* ログインの状態と森びとの役割は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <NewProduct />
      </Suspense>
    </main>
  );
}

async function NewProduct() {
  const { memberId, accessToken } = await requireProducer(PRODUCT_NEW_PATH);
  const applicationFeePercent = await getOwnApplicationFeePercent({
    memberId,
    accessToken,
  });
  if (applicationFeePercent === null) {
    // requireProducer を通った、役割が外れていない森びとでは起きない。
    throw new Error("森びとの行がありません");
  }
  return (
    <>
      <h1 className="font-heading text-title">商品を登録する</h1>
      <ProducerNav current={null} />
      <div className="mt-8">
        <ProductForm
          initial={newProductInput}
          initialPhotos={[]}
          initialTarget={null}
          savedMessage={null}
          published={false}
          applicationFeePercent={applicationFeePercent}
          limits={productFormLimits}
        />
      </div>
    </>
  );
}
