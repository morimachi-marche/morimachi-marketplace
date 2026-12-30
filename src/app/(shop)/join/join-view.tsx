import type { ReactNode } from "react";

import { Breadcrumb } from "@/components/breadcrumb";
import { buttonClass } from "@/components/button";
import { CardRow } from "@/components/card-row";
import { TextLink } from "@/components/text-link";

import {
  ProducerCard,
  type ProducerCardData,
} from "../producers/producer-card";

const FORM_ID = "application";

// title は、狭い幅で折り返してよい所で分ける(言葉の途中で折り返さないようにするため)。
const STEPS = [
  {
    title: ["申し込む"],
    text: "このページのフォームから、商品やサービスについて送ってください。",
  },
  {
    title: ["招待のメールが届く"],
    text: "出店をお願いする方に、登録のためのメールをお送りします。",
  },
  {
    title: ["登録して、", "商品やサービスを公開する"],
    text: "メールのリンクから登録すると、自分のページを作り、商品を売り始められます。",
  },
] as const;

const SECTION_CLASS =
  "mx-auto w-full max-w-content px-4 pt-12 tablet:px-6 pc:px-8";

// 出店の案内のページ(SCR-076。Issue #434)の中身。ページ(page.tsx)が読んだ値を受け取って示すだけにする
// (作業環境で、データベースなしに画面を確かめるため)。
// 上から、出店の流れ、出店の条件と費用、新しく出店した森びと(いないときは、見出しごと出さない)、申し込みのフォームの順に置く。
// 販売手数料の率は書かない。率は、変わることがあり、正しい内容は、利用規約(販売者向け)にあるためである。
export function JoinView({
  newProducers,
  children,
}: {
  newProducers: readonly ProducerCardData[];
  // 申し込みのフォーム。
  children: ReactNode;
}) {
  return (
    <main className="flex-1 pb-12">
      <Breadcrumb
        items={[{ label: "トップ", href: "/" }, { label: "出店について" }]}
      />
      <div className="mx-auto w-full max-w-content px-4 pt-6 tablet:px-6 pc:px-8">
        <h1 className="font-heading text-title pc:text-display">
          森町マルシェに出店しませんか
        </h1>
        <p className="mt-3">森町の商品やサービスを全国に発信できます。</p>
        <p className="mt-6">
          <a
            href={`#${FORM_ID}`}
            className={`${buttonClass()} w-full tablet:w-auto`}
          >
            出店を申し込む
          </a>
        </p>
      </div>

      <section aria-labelledby="join-steps-heading" className={SECTION_CLASS}>
        <h2 id="join-steps-heading" className="font-heading text-heading">
          出店の流れ
        </h2>
        <ol className="mt-4 grid gap-3 pc:grid-cols-3 pc:gap-6">
          {STEPS.map((step, index) => (
            <li
              key={step.title.join("")}
              className="flex gap-3 rounded-card bg-brand-surface p-4"
            >
              <span
                aria-hidden="true"
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-card font-bold text-white"
              >
                {index + 1}
              </span>
              <div className="min-w-0">
                <p className="font-heading text-price">
                  {step.title.map((part) => (
                    <span key={part} className="inline-block">
                      {part}
                    </span>
                  ))}
                </p>
                <p className="mt-1 text-card">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="join-terms-heading" className={SECTION_CLASS}>
        <h2 id="join-terms-heading" className="font-heading text-heading">
          出店の条件と費用
        </h2>
        <dl className="mt-4 divide-y divide-border rounded-card border border-border">
          <Term title="出店できる方">
            森町で、商品やサービスを提供している方
          </Term>
          <Term title="費用">
            販売手数料は、決済手数料と、森町マルシェの手数料(詳細は
            <TextLink href="/producer-terms">利用規約</TextLink>
            をご確認ください)の合計です。
          </Term>
          <Term title="必要な登録">
            売上を受け取るための登録(本人確認と銀行口座)と、特定商取引法に基づく表記の登録が必要です。
          </Term>
        </dl>
      </section>

      {newProducers.length > 0 ? (
        <section aria-labelledby="join-new-heading" className={SECTION_CLASS}>
          <h2 id="join-new-heading" className="font-heading text-heading">
            新しく出店した森びと
          </h2>
          <div className="mt-4">
            <CardRow
              label="新しく出店した森びと"
              itemClass="w-[56%] tablet:w-[30%] pc:w-[calc((100%-72px)/4)]"
            >
              {newProducers.map((producer) => (
                <ProducerCard
                  key={producer.producerId}
                  producer={producer}
                  preload={false}
                />
              ))}
            </CardRow>
          </div>
        </section>
      ) : null}

      <section
        id={FORM_ID}
        aria-labelledby="join-form-heading"
        className="mx-auto w-full max-w-form-wide scroll-mt-4 px-4 pt-12"
      >
        <h2 id="join-form-heading" className="font-heading text-heading">
          出店を申し込む
        </h2>
        {children}
      </section>
    </main>
  );
}

function Term({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="p-4 pc:flex pc:gap-6">
      <dt className="shrink-0 font-bold pc:w-[10em]">{title}</dt>
      <dd className="mt-1 pc:mt-0">{children}</dd>
    </div>
  );
}
