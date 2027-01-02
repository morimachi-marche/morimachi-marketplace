import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { Breadcrumb } from "@/components/breadcrumb";
import { ShareButton } from "@/components/share-button";
import { StatusBadge } from "@/components/status-badge";
import { TextLink } from "@/components/text-link";
import type { PublicProduct, ShippingFeeSummary } from "@/modules/product";

import type { ShopClosureTexts } from "../../shop-closure-text";
import { productListPath } from "../paths";
import { ProductGrid, yen } from "../product-card";
import { isLowStock } from "../low-stock";
import type { ProductCardData } from "../product-cards";
import { DetailTabs } from "./detail-tabs";
import { PhotoGallery } from "./photo-gallery";
import { PurchaseBar, PurchaseBox, PurchaseProvider } from "./purchase";
import {
  maxSelectableQuantity,
  type PurchaseDelivery,
} from "./purchase-amounts";

// 商品ページ(SCR-009)の中身。ページ(page.tsx)が読んだ値を受け取って示すだけにする(作業環境で、データベースなしに画面を確かめるため)。
// 配置は、見た目の案(Issue #371)の「商品ページ」のとおり。
// 送り先と数量を選んで送料と合計を出す欄(FR-032)は「商品ページの送料と合計」の作業で、「購入手続きに進む」は購入手続きを作る作業で足す。
// 店で受け取る商品は、送料と引渡時期を持たないため、受け取る場所、受け取る日、キャンセル料を示す(FR-315、FR-318。議事録_2026_1223)。

export type ProductPageSeller = {
  // 表示名。なければ、特定商取引法に基づく表記の氏名(名称)。
  name: string | null;
  photoUrl: string | null;
  // 店の所在地、売っているもの、紹介文。ページを公開している森びとだけが持つ。
  shopAddress: string | null;
  offerings: string | null;
  introduction: string | null;
  pagePath: string;
  legalNoticePath: string;
};

export function ProductPageView({
  product,
  photoUrls,
  shipping,
  shippingFrom,
  seller,
  closures,
  pageUrl,
  shippingRatesPath,
  moreProducts,
  purchase,
  purchaseAction,
  showShare = true,
  reportPath = null,
}: {
  product: PublicProduct;
  photoUrls: readonly string[];
  shipping: ShippingFeeSummary;
  // 発送元の都道府県の名前。発送する商品で、森びとが登録しているときだけ。
  shippingFrom: string | null;
  seller: ProductPageSeller;
  // 店の休み(Issue #509)。店で受け取る商品のときだけ渡す。
  closures: ShopClosureTexts | null;
  pageUrl: string;
  shippingRatesPath: string;
  // 販売停止中と在庫切れの商品ページの下に並べる、同じ森びとの、今買える商品(議事録_2026_1221)。
  moreProducts: readonly ProductCardData[];
  // お届け先と数量を選んで、送料と合計を示す枠と帯(FR-032)に渡す、送料。今買える商品のときだけ渡す。
  purchase: PurchaseDelivery | null;
  // 帯に置く、「購入手続きに進む」のボタン(購入手続きを作る作業で渡す)。
  purchaseAction?: ReactNode;
  // 「この商品をシェアする」を示すか。管理者が内容を確かめる表示(SCR-049)では、示さない(公開停止の商品のアドレスは開けないため)。
  showShare?: boolean;
  // 商品の報告のページ(Issue #465)。渡さないときは、「この商品について報告する」を示さない(管理者が内容を確かめる表示)。
  reportPath?: string | null;
}) {
  const pickup = product.fulfillmentMethod === "pickup";
  const view = (
    <main className="flex-1">
      <Breadcrumb
        items={[
          { label: "トップ", href: "/" },
          { label: "商品", href: productListPath() },
          { label: product.name },
        ]}
      />
      <div className="mx-auto w-full max-w-content pc:grid pc:grid-cols-2 pc:gap-12 pc:px-8 pc:pt-8">
        <PhotoGallery photoUrls={photoUrls} productName={product.name} />
        <div className="flex flex-col gap-3 px-4 pt-4 tablet:px-6 pc:px-0 pc:pt-0">
          <h1 className="text-heading font-bold break-words">{product.name}</h1>
          <Link
            href={seller.pagePath}
            className="flex items-center gap-3 border-y border-border py-3 text-text no-underline hover:bg-brand-surface"
          >
            <span className="relative size-11 shrink-0 overflow-hidden rounded-full bg-photo-round">
              {seller.photoUrl ? (
                <Image
                  src={seller.photoUrl}
                  alt=""
                  fill
                  sizes="44px"
                  className="object-cover"
                />
              ) : null}
            </span>
            <span className="min-w-0 flex-1">
              {seller.shopAddress ? (
                <span className="block truncate text-note text-text-muted">
                  {seller.shopAddress}
                </span>
              ) : null}
              <span className="block truncate font-heading text-price">
                {seller.name ?? "森びとのページ"}
              </span>
            </span>
            <ChevronRight />
          </Link>
          <div className="flex items-end justify-between gap-3">
            {product.state === "available" ? (
              <StatusBadge kind="selling">販売中</StatusBadge>
            ) : product.state === "soldOut" ? (
              <StatusBadge kind="soldOut">在庫切れ</StatusBadge>
            ) : (
              <StatusBadge kind="stopped">販売停止中</StatusBadge>
            )}
            <div className="text-right">
              <p className="text-display leading-tight font-bold">
                {yen(product.price)}
              </p>
              <p className="text-note text-text-muted">{priceNote(shipping)}</p>
            </div>
          </div>
          {product.salesStopNote ? (
            <p className="rounded-card bg-surface-muted p-4 break-words">
              <span className="block text-note font-bold text-text-muted">
                森びとから
              </span>
              {product.salesStopNote}
            </p>
          ) : null}
          {product.state === "available" && product.stock !== null ? (
            isLowStock(product.stock) ? (
              <p className="text-card font-bold text-error">
                残り{product.stock.toLocaleString("ja-JP")}
                {product.unitLabel} ご注文はお早めに
              </p>
            ) : (
              <p className="text-card text-text-muted">在庫あり</p>
            )
          ) : null}
          {purchase ? (
            <PurchaseBox shippingRatesPath={shippingRatesPath} />
          ) : null}
          <div className="flex flex-col gap-2 rounded-card bg-brand-surface p-4">
            <h2 className="font-bold text-brand">
              {pickup ? "受け取りについて" : "お届けについて"}
            </h2>
            <dl className="flex flex-col gap-2">
              {pickup ? (
                <>
                  <Row term="受け取り">
                    店で受け取る商品です。発送はしません。
                  </Row>
                  {product.pickupPlace ? (
                    <Row term="受け取る場所">{product.pickupPlace}</Row>
                  ) : null}
                  <Row term="受け取る日">購入手続きで選びます。</Row>
                  {closures?.weekdays ? (
                    <Row term="定休日">{closures.weekdays}</Row>
                  ) : null}
                  {closures && closures.temporary.length > 0 ? (
                    <Row term="臨時の休み">
                      <span className="whitespace-pre-line">
                        {closures.temporary.join("\n")}
                      </span>
                    </Row>
                  ) : null}
                  {product.cancellationFeePercent !== null ? (
                    <Row term="キャンセル料">
                      {product.cancellationFeePercent === 0
                        ? "かかりません。"
                        : `受け取る日の前日までは、かかりません。当日のキャンセルと、受け取りに来られなかったときは、代金の${product.cancellationFeePercent}%がかかります。`}
                    </Row>
                  ) : null}
                </>
              ) : (
                <>
                  {purchase ? null : (
                    <Row term="送料">
                      <ShippingText
                        shipping={shipping}
                        shippingRatesPath={shippingRatesPath}
                      />
                    </Row>
                  )}
                  {product.deliveryDays !== null ? (
                    <Row term="発送の目安">
                      注文から{product.deliveryDays}日以内
                    </Row>
                  ) : null}
                  {product.noHokkaidoOkinawa ? (
                    <Row term="お届け先">
                      北海道と沖縄には、お届けできません。
                    </Row>
                  ) : null}
                </>
              )}
              <Row term="返品">
                {product.acceptsBuyerReturns
                  ? "お客様の都合による返品を、受け付けます。"
                  : "お客様の都合による返品は、受け付けていません。"}
                商品に不具合があったときは、注文の画面から申し出てください。
              </Row>
            </dl>
          </div>
          {showShare ? (
            <ShareButton
              url={pageUrl}
              text={`${product.name} | 森町マルシェ`}
              label="この商品をシェアする"
              fullWidth
            />
          ) : null}
        </div>
      </div>
      <div className="mx-auto w-full max-w-content pt-6 pc:px-8 pc:pt-12">
        <DetailTabs
          tabs={[
            {
              label: "商品について",
              content: (
                <section className="flex flex-col gap-4 px-4 tablet:px-6 pc:px-0">
                  <p className="max-w-prose break-words whitespace-pre-wrap">
                    {product.description}
                  </p>
                  {product.labeling || shippingFrom ? (
                    <dl className="max-w-form-wide border-t border-border">
                      {product.labeling ? (
                        <TableRow term="商品の表示">
                          <span className="whitespace-pre-wrap">
                            {product.labeling}
                          </span>
                        </TableRow>
                      ) : null}
                      {shippingFrom ? (
                        <TableRow term="発送元">{shippingFrom}</TableRow>
                      ) : null}
                    </dl>
                  ) : null}
                  <p>
                    <TextLink
                      href={seller.legalNoticePath}
                      className="inline-flex min-h-11 items-center text-card"
                    >
                      特定商取引法に基づく表記
                    </TextLink>
                  </p>
                </section>
              ),
            },
            {
              label: "森びとについて",
              content: (
                <section className="flex flex-col gap-4 px-4 tablet:px-6 pc:px-0">
                  <div>
                    <p className="font-heading text-heading break-words">
                      {seller.name ?? "森びと"}
                    </p>
                    {seller.offerings ? (
                      <p className="text-card break-words text-text-muted">
                        {seller.offerings}
                      </p>
                    ) : null}
                  </div>
                  {seller.introduction ? (
                    <p className="line-clamp-6 max-w-prose break-words whitespace-pre-wrap">
                      {seller.introduction}
                    </p>
                  ) : null}
                  <p className="flex flex-col gap-1">
                    <TextLink
                      href={seller.pagePath}
                      className="inline-flex min-h-11 items-center"
                    >
                      森びとのページを見る
                    </TextLink>
                    <TextLink
                      href={seller.legalNoticePath}
                      className="inline-flex min-h-11 items-center text-card"
                    >
                      特定商取引法に基づく表記
                    </TextLink>
                  </p>
                </section>
              ),
            },
          ]}
        />
      </div>
      {moreProducts.length > 0 ? (
        <section
          aria-labelledby="more-products-heading"
          className="mx-auto flex w-full max-w-content flex-col gap-4 px-4 pt-8 tablet:px-6 pc:px-8 pc:pt-12"
        >
          <h2
            id="more-products-heading"
            className="font-heading text-heading pc:text-title"
          >
            この森びとの、今買える商品
          </h2>
          <ProductGrid products={moreProducts} showSeller={false} />
        </section>
      ) : null}
      {/* 商品ページは、商品の魅力を伝える場所のため、報告のリンクは、小さく、ページのいちばん下に置く(Issue #465) */}
      {reportPath ? (
        <p className="mx-auto mt-8 w-full max-w-content px-4 tablet:px-6 pc:px-8">
          <Link
            href={reportPath}
            rel="nofollow"
            className="inline-flex min-h-11 items-center text-note text-text-muted underline"
          >
            この商品について報告する
          </Link>
        </p>
      ) : null}
      {purchase ? (
        <PurchaseBar action={purchaseAction} />
      ) : (
        <div className="pb-12" />
      )}
    </main>
  );
  return purchase ? (
    <PurchaseProvider
      product={{
        price: product.price,
        unitLabel: product.unitLabel,
        maxSelectable: maxSelectableQuantity(product),
        freeShippingFrom: product.freeShippingMinQuantity,
        delivery: purchase,
      }}
    >
      {view}
    </PurchaseProvider>
  ) : (
    view
  );
}

// 価格の下の文。店で受け取る商品は送料がないため「税込」だけにする。
function priceNote(shipping: ShippingFeeSummary): string {
  switch (shipping.kind) {
    case "pickup":
      return "税込";
    case "free":
      return "税込/送料無料";
    default:
      return "税込/送料別";
  }
}

// 送り先を選ぶ前に示す送料(FR-287)。
function ShippingText({
  shipping,
  shippingRatesPath,
}: {
  shipping: ShippingFeeSummary;
  shippingRatesPath: string;
}) {
  switch (shipping.kind) {
    case "free":
      return <>送料無料</>;
    case "flat":
      return <>全国一律 {yen(shipping.amount)}</>;
    case "regional":
      return (
        <>
          {yen(shipping.min)}
          {shipping.max > shipping.min ? `〜${yen(shipping.max)}` : ""}
          (お届け先の地域で変わります){" "}
          <TextLink href={shippingRatesPath}>送料について(運賃表)</TextLink>
        </>
      );
    default:
      // 求められないときは、額を示さない(誤った額を示さないため)。
      return <>購入手続きで確かめられます。</>;
  }
}

function Row({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex flex-col tablet:flex-row tablet:gap-3">
      <dt className="shrink-0 text-card font-bold tablet:w-26 tablet:text-body">
        {term}
      </dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

function TableRow({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 border-b border-border py-3">
      <dt className="w-24 shrink-0 font-bold">{term}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

function ChevronRight() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0 text-brand"
    >
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}
