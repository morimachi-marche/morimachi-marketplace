import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { buttonClass } from "@/components/button";
import { FormSection } from "@/components/form-section";
import { BackLink } from "@/components/text-link";
import { requireProducer } from "@/lib/current-producer";
import { requireEnv } from "@/lib/env";
import { oneYearLater, todayInJapan } from "@/lib/japan-date";
import {
  ARTICLE_MAX_COUNT,
  BUSINESS_HOURS_MAX_LENGTH,
  DISPLAY_NAME_MAX_LENGTH,
  getProducerLegalNoticeDefaults,
  getProducerPage,
  getProducerProfile,
  getShopClosures,
  INTRODUCTION_MAX_LENGTH,
  listOwnPageArticles,
  listOwnProducerPageOpenHides,
  missingForPublicPage,
  producerPageState,
  OFFERINGS_MAX_LENGTH,
  producerPhotoUrl,
  REPRESENTATIVE_NAME_MAX_LENGTH,
  SELLER_ADDRESS_LINE_MAX_LENGTH,
  SELLER_BUILDING_MAX_LENGTH,
  SELLER_NAME_MAX_LENGTH,
  SHOP_ADDRESS_MAX_LENGTH,
} from "@/modules/producer";

import { producerPagePath } from "../../(shop)/producers/[producerId]/paths";
import { PRODUCER_SETTINGS_PATH } from "../producer-paths";
import { ARTICLES_PATH } from "./articles/state";
import { ShopClosuresForm } from "./shop-closures-form";
import { PageForm, type PageFormLimits, ShopForm } from "./page-forms";
import { PageHiddenNotice, PageStatus } from "./page-status";
import {
  LegalNoticeForm,
  type ProfileFormLimits,
  ShippingOriginForm,
  YamatoCreditContractForm,
} from "./profile-forms";
import { PROFILE_PATH, PROFILE_RESULTS, type ProfileResult } from "./state";

export const metadata: Metadata = {
  title: "森びとの情報",
};

const limits: ProfileFormLimits = {
  sellerNameMaxLength: SELLER_NAME_MAX_LENGTH,
  representativeNameMaxLength: REPRESENTATIVE_NAME_MAX_LENGTH,
  addressLineMaxLength: SELLER_ADDRESS_LINE_MAX_LENGTH,
  buildingMaxLength: SELLER_BUILDING_MAX_LENGTH,
};

const pageLimits: PageFormLimits = {
  displayNameMaxLength: DISPLAY_NAME_MAX_LENGTH,
  offeringsMaxLength: OFFERINGS_MAX_LENGTH,
  introductionMaxLength: INTRODUCTION_MAX_LENGTH,
  shopAddressMaxLength: SHOP_ADDRESS_MAX_LENGTH,
  businessHoursMaxLength: BUSINESS_HOURS_MAX_LENGTH,
};

// 生産者の情報(SCR-039)。特定商取引法に基づく表記(FR-012)、生産者のページの情報(FR-014、FR-289、FR-290、FR-292、FR-332)、紹介の記事の画面への入口(FR-291)、発送元の都道府県(FR-028)、
// ヤマト運輸との掛売り契約の有無(FR-286)を登録し、更新する。表記の入力欄には、生産者が Stripe に登録した情報を、最初の値として入れる(FR-282)。ページの情報のほかは、だれでも読める公開の情報の表に置く。ページの情報は、生産者が公開する(FR-334)まで、本人と管理者だけが読める。公開、プレビュー(FR-336)、準備中に戻す操作(FR-335)も、この画面で行う。掛売り契約の有無は、地域別の送料を求めるために使い、購入者が見るページ(生産者のページ(SCR-010)、表記のページ(SCR-011)、商品ページ)には示さない。
export default function ProducerProfilePage({
  searchParams,
}: PageProps<"/producer/profile">) {
  return (
    <main className="mx-auto w-full max-w-form-wide flex-1 px-4 py-8">
      {/* ログインの状態と生産者の役割は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components)。
          見出しも中に置き、生産者でない会員には、生産者の画面の見出しを示さない */}
      <Suspense>
        <ProducerProfile searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ProducerProfile({
  searchParams,
}: Pick<PageProps<"/producer/profile">, "searchParams">) {
  const { accessToken, producer } = await requireProducer(PROFILE_PATH);
  const owner = { accessToken, producerId: producer.producerId };
  const [profile, page, articles, closures] = await Promise.all([
    getProducerProfile(accessToken, producer.producerId),
    getProducerPage(accessToken, producer.producerId),
    listOwnPageArticles(owner),
    getShopClosures(producer.producerId),
  ]);
  const today = todayInJapan();
  if (!profile || !page) {
    // 行は、生産者の役割が付くときに作るため、役割が外れていない生産者では起きない。
    throw new Error("生産者の公開の情報の行がありません");
  }
  // 管理者が公開停止にしているときだけ、解除されていない公開停止の理由を読む(FR-302)。
  const pageState = producerPageState(page);
  const hides =
    pageState === "hidden" ? await listOwnProducerPageOpenHides(owner) : [];
  const { result } = await searchParams;
  // 保存の結果は、保存したフォームのボタンのすぐ上に示す。
  const savedMessage = (saved: ProfileResult) =>
    result === saved ? PROFILE_RESULTS[saved] : null;
  const notice = profile.legalNotice;
  // Next.js は、前に開いたページを見えない状態で残し、フォームの状態(useState)も残す。
  // 保存した値が変わったときに、フォームを作り直すため、最初の値を key にする。
  // 表記をまだ保存していない生産者には、Stripe に登録した情報を、入力欄の最初の値として示す(FR-282)。
  // 保存した表記がある生産者には、保存した値を示し、Stripe からは読まない。
  const legalNoticeInitial = notice
    ? {
        sellerType: notice.sellerType,
        sellerName: notice.sellerName,
        representativeName: notice.representativeName ?? "",
        postalCode: notice.postalCode,
        prefectureCode: String(notice.prefectureCode),
        addressLine: notice.addressLine,
        building: notice.building ?? "",
        phone: notice.phone,
      }
    : await getProducerLegalNoticeDefaults(producer.stripeAccountId);
  const prefilled =
    notice === null &&
    Object.values(legalNoticeInitial).some((value) => value !== "");
  const pageInitial = {
    displayName: profile.displayName ?? "",
    offerings: page.offerings ?? "",
    introduction: page.introduction ?? "",
  };
  const photo = (path: string | null) =>
    path === null ? null : { path, url: producerPhotoUrl(path) };
  const pagePhotos = {
    cover: photo(page.coverPhotoPath),
    profile: photo(page.profilePhotoPath),
  };
  const shopInitial = {
    shopAddress: page.shopAddress ?? "",
    businessHours: page.businessHours ?? "",
    instagram: page.links.instagram ?? "",
    line: page.links.line ?? "",
    x: page.links.x ?? "",
    facebook: page.links.facebook ?? "",
    website: page.links.website ?? "",
  };
  const yamatoCreditContractInitial = {
    hasContract:
      profile.yamatoCreditContract === null
        ? ""
        : profile.yamatoCreditContract
          ? "yes"
          : "no",
  };
  const shippingOriginInitial = {
    prefectureCode:
      profile.shippingPrefectureCode === null
        ? ""
        : String(profile.shippingPrefectureCode),
  };

  return (
    <>
      <BackLink href={PRODUCER_SETTINGS_PATH}>基本設定に戻る</BackLink>
      <h1 className="mt-2 font-heading text-title">森びとの情報</h1>
      {pageState === "hidden" ? (
        <PageHiddenNotice
          hides={hides}
          reportResult={savedMessage("page_fix_reported")}
        />
      ) : null}
      <div className="mt-8 flex flex-col gap-10">
        <FormSection
          id="legal-notice"
          title="特定商取引法に基づく表記"
          description="購入者が商品を買う前に確かめられるよう、サイトで公開されます。表記を入れるまでは、商品を出品できません。"
        >
          <LegalNoticeForm
            key={JSON.stringify(legalNoticeInitial)}
            initial={legalNoticeInitial}
            savedMessage={savedMessage("legal_notice_saved")}
            prefilled={prefilled}
            limits={limits}
          />
        </FormSection>

        <FormSection
          id="producer-page"
          title="森びとのページ"
          description="あなたのお店を、お客さんに紹介するページです。商品やサービスの魅力をアピールしてください。"
        >
          <PageStatus
            state={pageState}
            published={page.publishedAt !== null}
            missing={missingForPublicPage(profile.displayName, page)}
            pagePath={producerPagePath(producer.producerId)}
            pageUrl={new URL(
              producerPagePath(producer.producerId),
              requireEnv("SITE_URL"),
            ).toString()}
            shareText={
              profile.displayName
                ? `${profile.displayName} | 森町マルシェ`
                : "森町マルシェ"
            }
            result={
              savedMessage("page_published") ??
              savedMessage("page_unpublished") ??
              savedMessage("page_publish_missing")
            }
          />
          <FormSection
            id="producer-page-content"
            title="プロフィール"
            headingLevel={3}
          >
            <PageForm
              key={JSON.stringify([pageInitial, pagePhotos])}
              initial={pageInitial}
              initialPhotos={pagePhotos}
              savedMessage={savedMessage("page_saved")}
              limits={pageLimits}
            />
          </FormSection>
          <FormSection
            id="producer-shop"
            title="店の情報と SNS"
            description="どれも、なければ空のままにします。入れた項目だけが、ページに出ます。"
            headingLevel={3}
          >
            <ShopForm
              key={JSON.stringify(shopInitial)}
              initial={shopInitial}
              savedMessage={savedMessage("shop_saved")}
              limits={pageLimits}
            />
          </FormSection>
          <FormSection
            id="producer-shop-closures"
            title="店の休み"
            description="店が休みの日を、あなたのページと、店で受け取る商品のページに出します。発送する商品は、休みの日も注文を受け付けます。"
            headingLevel={3}
          >
            <ShopClosuresForm
              key={JSON.stringify(closures)}
              initial={closures}
              today={today}
              lastDay={oneYearLater(today)}
              savedMessage={savedMessage("shop_closures_saved")}
            />
          </FormSection>
          <FormSection
            id="producer-articles"
            title="こだわりの記事"
            description={`売っているものへのこだわりや、店のことを、写真と文で伝えます。あなたのページに「こだわり」として出ます。${ARTICLE_MAX_COUNT}件まで登録できます。`}
            headingLevel={3}
          >
            <p>
              {articles.length === 0
                ? "記事は、まだありません。"
                : `${articles.length}件を登録しています。`}
            </p>
            <Link
              href={ARTICLES_PATH}
              className={buttonClass({ variant: "outline", fullWidth: true })}
            >
              {articles.length === 0
                ? "記事を登録する"
                : "記事を登録・編集する"}
            </Link>
          </FormSection>
        </FormSection>

        <FormSection
          id="shipping-origin"
          title="発送元"
          description="ヤマト運輸の基本料金は、発送元の都道府県と、お届け先の都道府県で決まります。発送元を入れるまでは、商品を出品できません。"
        >
          <ShippingOriginForm
            key={JSON.stringify(shippingOriginInitial)}
            initial={shippingOriginInitial}
            savedMessage={savedMessage("shipping_origin_saved")}
          />
        </FormSection>

        <FormSection
          id="yamato-credit-contract"
          title="ヤマト運輸との掛売り契約"
          description="送料の決め方が「地域別(ヤマト運輸の基本料金)」の商品で、発送元と同じ都道府県に送るときの送料に使います。結んでいない場合は、ヤマト運輸の同一都道府県内運賃になります(同一都道府県内運賃がない発送元を除きます)。結んでいる場合と、答えるまでは、通常の運賃になります。購入者が見るページには表示されません。"
        >
          <YamatoCreditContractForm
            key={JSON.stringify(yamatoCreditContractInitial)}
            initial={yamatoCreditContractInitial}
            savedMessage={savedMessage("yamato_credit_contract_saved")}
          />
        </FormSection>
      </div>
    </>
  );
}
