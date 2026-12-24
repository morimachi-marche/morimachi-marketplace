import type { Metadata } from "next";
import { Suspense } from "react";

import { listMemberAddresses } from "@/modules/account";

import { memberAccessToken } from "../access-token";
import { AddressForm } from "../address-form";
import { addressFormLimits } from "../form-limits";
import { ADDRESS_RESULTS, ADDRESSES_PATH } from "../state";
import { BackLink } from "@/components/text-link";

export const metadata: Metadata = {
  title: "お届け先を更新する",
};

// 送り先の住所(SCR-030)の更新。ほかの会員の住所と、ほかの画面で消された住所は、見つからないと示す。
export default function EditAddressPage({
  params,
}: PageProps<"/account/addresses/[id]">) {
  return (
    <main className="mx-auto w-full max-w-form-wide flex-1 px-4 py-8">
      <h1 className="font-heading text-title">お届け先を更新する</h1>
      <Suspense>
        <EditAddress params={params} />
      </Suspense>
    </main>
  );
}

async function EditAddress({
  params,
}: Pick<PageProps<"/account/addresses/[id]">, "params">) {
  const { id } = await params;
  const accessToken = await memberAccessToken(`${ADDRESSES_PATH}/${id}`);
  const address = (await listMemberAddresses(accessToken))?.find(
    (item) => item.id === id,
  );
  if (!address) {
    return (
      <div className="mt-6 space-y-3">
        <p role="alert">{ADDRESS_RESULTS.not_found}</p>
        <p>
          <BackLink href={ADDRESSES_PATH}>お届け先の一覧に戻る</BackLink>
        </p>
      </div>
    );
  }
  const initial = {
    recipientName: address.recipientName,
    postalCode: address.postalCode,
    prefectureCode: String(address.prefectureCode),
    addressLine: address.addressLine,
    building: address.building ?? "",
    phone: address.phone,
    makeDefault: address.isDefault,
  };
  // Next.js は、前に開いたページを見えない状態で残し、フォームの状態(useState)も残す。
  // 最初の値が変わったときに、フォームを作り直すため、最初の値を key にする。
  return (
    <AddressForm
      key={JSON.stringify(initial)}
      addressId={address.id}
      submitLabel="更新する"
      limits={addressFormLimits}
      initial={initial}
    />
  );
}
