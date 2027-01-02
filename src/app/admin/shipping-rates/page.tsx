import type { Metadata } from "next";
import { Suspense } from "react";

import { todayInJapan } from "@/lib/japan-date";
import {
  COOL_SIZES,
  getShippingRateTable,
  SHIPPING_REGIONS,
  SHIPPING_SIZES,
} from "@/modules/product";

import { adminAccessToken } from "../access-token";
import { ADMIN_SETTINGS_PATH } from "../admin-paths";
import { ShippingRatesImportForm } from "./import-form";
import {
  SHIPPING_RATES_DOWNLOAD_PATH,
  SHIPPING_RATES_RESULTS,
  type ShippingRatesResult,
} from "./state";
import { BackLink, TEXT_LINK_CLASS } from "@/components/text-link";
import { Notice } from "@/components/notice";

export const metadata: Metadata = {
  title: "運賃表の取り込み",
  robots: { index: false, follow: false },
};

// 運賃表の取り込み(SCR-050)。管理者が、ヤマト運輸の運賃一覧表と同じ形の CSV で、運賃表をまとめて置き換える(FR-029)。
// 2段階目を終えた管理者(オーナーとスタッフ)だけが開ける(AUTH-008、AUTH-013)。
// 今の運賃表は、同じ形の CSV で書き出せる。改定された額だけを直して取り込めるようにするためである。
export default function ShippingRatesAdminPage({
  searchParams,
}: PageProps<"/admin/shipping-rates">) {
  return (
    <main className="mx-auto w-full max-w-content flex-1 px-4 py-8">
      <h1 className="font-heading text-title">運賃表の取り込み</h1>
      <p className="mt-4">
        <BackLink href={ADMIN_SETTINGS_PATH}>基本設定に戻る</BackLink>
      </p>
      {/* ログインの状態は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <ShippingRatesAdmin searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ShippingRatesAdmin({
  searchParams,
}: Pick<PageProps<"/admin/shipping-rates">, "searchParams">) {
  await adminAccessToken();
  const table = await getShippingRateTable();
  const { result } = await searchParams;
  const shown =
    typeof result === "string" && Object.hasOwn(SHIPPING_RATES_RESULTS, result)
      ? (result as ShippingRatesResult)
      : null;

  return (
    <>
      {shown &&
        (shown === "imported" ? (
          <p
            role="status"
            className="mt-6 rounded-input border border-brand bg-brand-surface p-3"
          >
            {SHIPPING_RATES_RESULTS[shown]}
          </p>
        ) : (
          <Notice kind="error" className="mt-6">
            {SHIPPING_RATES_RESULTS[shown]}
          </Notice>
        ))}

      <section aria-labelledby="current-heading" className="mt-6">
        <h2 id="current-heading" className="font-heading text-heading">
          今の運賃表
        </h2>
        <dl className="mt-2 space-y-1">
          <div>
            <dt className="inline font-bold">いつ確かめた運賃か: </dt>
            <dd className="inline">{table.checkedOn}</dd>
          </div>
          <div>
            <dt className="inline font-bold">取り込んだ日時: </dt>
            <dd className="inline">{formatDateTime(table.importedAt)}</dd>
          </div>
        </dl>
        <p className="mt-2">
          {/* CSV のファイルを返す入口のため、ページの移動ではなく、ファイルの取得として開く */}
          <a
            href={SHIPPING_RATES_DOWNLOAD_PATH}
            download
            className={TEXT_LINK_CLASS}
          >
            今の運賃表を CSV でダウンロードする
          </a>
        </p>
      </section>

      <section aria-labelledby="import-heading" className="mt-8">
        <h2 id="import-heading" className="font-heading text-heading">
          CSV を取り込む
        </h2>
        <p className="mt-2">
          ヤマト運輸の宅急便運賃一覧表(全国一覧・現金でのお支払い)と同じ並びの
          CSV
          を選んでください。1行目は見出し、続く96行は発送元の地域とサイズごとの運賃、最後の4行はクール宅急便の料金です。ダウンロードした
          CSV
          の額を直して取り込めます。取り込むと、今の運賃表は、ファイルの中身にまとめて置き換わります。
        </p>
        <ShippingRatesImportForm
          // 取り込んで同じページに戻ったときに、取り込む前に示した中身とボタンを消すため、作り直す。
          key={`${table.importedAt}:${shown ?? ""}`}
          regions={SHIPPING_REGIONS}
          sizes={SHIPPING_SIZES}
          coolSizes={COOL_SIZES}
          today={todayInJapan()}
        />
      </section>
    </>
  );
}

const dateTimeFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  dateStyle: "medium",
  timeStyle: "short",
});

function formatDateTime(value: string): string {
  return dateTimeFormat.format(new Date(value));
}
