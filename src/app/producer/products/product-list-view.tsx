import Image from "next/image";
import Link from "next/link";

import { buttonClass } from "@/components/button";
import { Notice } from "@/components/notice";
import { CopyUrlButton, ShareButton } from "@/components/share-button";
import { StatusBadge } from "@/components/status-badge";
import { TextLink } from "@/components/text-link";
import {
  OWN_PRODUCTS_PAGE_SIZE,
  type OwnProductsView,
  productListStatus,
  type ProductListStatus,
  productPhotoUrl,
  type ProductSummary,
  SALES_STOP_NOTE_MAX_LENGTH,
} from "@/modules/product";
import type { ProducerPageState } from "@/modules/producer";

import { producerPagePath } from "../../(shop)/producers/[producerId]/paths";
import { ProducerNav } from "../producer-nav";
import { PROFILE_PATH } from "../profile/state";
import { DeleteDraftButton } from "./delete-draft-button";
import { HiddenProductNotice } from "./hidden-notice";
import {
  archiveProductAction,
  copyProductAction,
  setSalesStoppedAction,
  unarchiveProductAction,
} from "./list-actions";
import { visiblePages } from "./pagination";
import { PRODUCT_STATUS_BADGE } from "./product-status";
import { SalesStopNote, StopSalesButton } from "./sales-stop-note";
import {
  PRODUCT_LIST_PATH,
  PRODUCT_NEW_PATH,
  productEditPath,
  productListPath,
  productPagePath,
} from "./state";

// 商品の一覧(SCR-037)の画面の中身、カード、ページ送り。

// 商品の一覧の画面の中身。ページ(page.tsx)が読んだ値を受け取って示すだけにする(作業環境で、ログインなしに画面を確かめるため)。
export function ProductListView({
  products,
  hiddenProducts,
  counts,
  view,
  page,
  pageCount,
  siteUrl,
  producerId,
  displayName,
  pageState,
  message,
  paymentsStopped,
  hideReasons,
}: {
  // 今のタブの、今のページの商品。
  products: ProductSummary[];
  // 管理者が公開停止にしている商品(FR-177)。どのタブにも入れず、タブの上に、理由と一緒に示す(FR-180)。
  hiddenProducts: ProductSummary[];
  // 管理者が公開停止にした商品の、理由(FR-180)。商品の id ごと。公開停止の商品がないときは、空である。
  hideReasons: Record<string, string>;
  // タブごとの商品の数。公開停止の商品は、数えない。
  counts: Record<OwnProductsView, number>;
  // 今のタブ(公開中、非公開、下書き。FR-325)。
  view: OwnProductsView;
  page: number;
  pageCount: number;
  siteUrl: string;
  producerId: string;
  displayName: string | null;
  // 森びとのページの状態。「シェアする」は、公開しているときだけ示す(FR-309)。準備中のページは、広めても中身がないため、
  // 公開への案内を示す。管理者が公開停止にしているページでは、公開停止であることを示す(FR-301)。
  pageState: ProducerPageState;
  // 操作のあとに示す文。
  message: string | null;
  // 受け付けが止まっていて、お客さんがどの商品も買えないか(FR-034)。
  paymentsStopped: boolean;
}) {
  const producerPageUrl = new URL(
    producerPagePath(producerId),
    siteUrl,
  ).toString();
  const total = counts[view];
  const first = (page - 1) * OWN_PRODUCTS_PAGE_SIZE + 1;
  const last = first + products.length - 1;
  return (
    <>
      <h1 className="font-heading text-title">商品</h1>
      <ProducerNav current={PRODUCT_LIST_PATH} />

      {message ? (
        <Notice kind="info" className="mt-6">
          {message}
        </Notice>
      ) : null}
      {paymentsStopped ? (
        <Notice
          kind="info"
          title="今は、お客さんは商品を注文できません"
          className="mt-6"
        >
          <p>
            お支払いの受け付けが止まっています。受け取りの登録を終えると、公開した商品の注文を受けられます。
          </p>
          <p className="mt-2">
            <TextLink
              href="/producer/onboarding"
              className="inline-flex min-h-11 items-center"
            >
              受け取りの登録に進む
            </TextLink>
          </p>
        </Notice>
      ) : null}

      <div className="mt-6 flex flex-col gap-4">
        <Link
          href={PRODUCT_NEW_PATH}
          className={buttonClass({ fullWidth: true })}
        >
          <PlusIcon />
          商品を登録する
        </Link>

        <section
          aria-labelledby="producer-share-heading"
          className="flex flex-col gap-3 rounded-card bg-brand-surface p-4"
        >
          <h2 id="producer-share-heading" className="font-bold">
            {pageState === "public"
              ? "あなたのページを、Instagram や LINE で知らせましょう"
              : pageState === "hidden"
                ? "あなたのページは、公開停止になっています"
                : "ページを公開すると、Instagram や LINE で知らせられます"}
          </h2>
          {pageState === "public" ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                <ShareButton
                  url={producerPageUrl}
                  text={
                    displayName
                      ? `${displayName} | 森町マルシェ`
                      : "森町マルシェ"
                  }
                  variant="primary"
                  fullWidth
                />
                <CopyUrlButton url={producerPageUrl} fullWidth />
              </div>
              <TextLink
                href={producerPagePath(producerId)}
                className="inline-flex min-h-11 items-center self-start"
              >
                自分のページを見る
              </TextLink>
            </>
          ) : pageState === "hidden" ? (
            <>
              <p>
                森町マルシェが、あなたのページを公開停止にしています。商品と注文は、変わりません。
              </p>
              <TextLink
                href={PROFILE_PATH}
                className="inline-flex min-h-11 items-center self-start"
              >
                森びとの情報で、理由を確かめる
              </TextLink>
            </>
          ) : (
            <>
              <p>あなたのページは、まだ準備中です。</p>
              <TextLink
                href={PROFILE_PATH}
                className="inline-flex min-h-11 items-center self-start"
              >
                森びとの情報を入れて、公開する
              </TextLink>
            </>
          )}
        </section>
      </div>

      {hiddenProducts.length > 0 ? (
        <section aria-labelledby="hidden-products-heading" className="mt-8">
          <h2 id="hidden-products-heading" className="font-bold">
            公開停止の商品({hiddenProducts.length.toLocaleString("ja-JP")})
          </h2>
          <ul
            aria-label="公開停止の商品"
            className="mt-2 border-t border-border"
          >
            {hiddenProducts.map((item) => (
              <ProductItem
                key={item.productId}
                product={item}
                page={page}
                view={view}
                siteUrl={siteUrl}
                hideReason={hideReasons[item.productId] ?? null}
              />
            ))}
          </ul>
        </section>
      ) : null}

      <ViewTabs view={view} counts={counts} />

      {total === 0 ? (
        <p className="mt-6">
          {counts.published + counts.private + counts.draft === 0 &&
          hiddenProducts.length === 0
            ? "商品は、まだありません。「商品を登録する」から登録してください。"
            : EMPTY_TEXT[view]}
        </p>
      ) : (
        <>
          <p className="mt-6 text-note text-text-muted">
            {pageCount === 1
              ? `全${total}件`
              : first === last
                ? `全${total}件のうち ${first}件目`
                : `全${total}件のうち ${first}〜${last}件目`}
          </p>
          <ul aria-label="商品" className="mt-2 border-t border-border">
            {products.map((item) => (
              <ProductItem
                key={item.productId}
                product={item}
                page={page}
                view={view}
                siteUrl={siteUrl}
                hideReason={hideReasons[item.productId] ?? null}
              />
            ))}
          </ul>
          {pageCount > 1 ? (
            <Pagination page={page} pageCount={pageCount} view={view} />
          ) : null}
        </>
      )}
    </>
  );
}

const EMPTY_TEXT: Record<OwnProductsView, string> = {
  published: "公開中の商品はありません。",
  private: "非公開の商品はありません。",
  draft: "下書きはありません。",
};

// 「公開中」「非公開」「下書き」を切り替えるタブ(FR-325)。お客さんに見える商品(公開中)と、見えない商品(非公開、下書き)を分ける。
// どのタブにも件数を示し、ほかのタブに商品があることに気づけるようにする。
function ViewTabs({
  view,
  counts,
}: {
  view: OwnProductsView;
  counts: Record<OwnProductsView, number>;
}) {
  const tabs: { view: OwnProductsView; label: string }[] = [
    { view: "published", label: "公開中" },
    { view: "private", label: "非公開" },
    { view: "draft", label: "下書き" },
  ];
  return (
    <nav aria-label="商品の表示" className="mt-8 flex border-b border-border">
      {tabs.map((tab) => {
        const label = `${tab.label}(${counts[tab.view].toLocaleString("ja-JP")})`;
        return tab.view === view ? (
          <span
            key={tab.view}
            aria-current="page"
            className={`${TAB_CLASS} border-brand-light font-bold text-text`}
          >
            {label}
          </span>
        ) : (
          <Link
            key={tab.view}
            href={productListPath(1, tab.view)}
            className={`${TAB_CLASS} border-transparent text-text-muted hover:text-text`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

// 押す場所は、高さ 44px 以上にする。選んだタブは、明るい緑の下線で示す(globals.css の --color-brand-light)。
const TAB_CLASS =
  "-mb-px inline-flex min-h-11 flex-1 items-center justify-center border-b-4 px-2 no-underline";

function PlusIcon() {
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
      className="shrink-0"
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function ProductItem({
  product,
  page,
  view,
  siteUrl,
  hideReason,
}: {
  product: ProductSummary;
  page: number;
  view: OwnProductsView;
  siteUrl: string;
  // 管理者が公開停止にした理由。公開停止でない商品と、記録を読めなかったときは null。
  hideReason: string | null;
}) {
  const badge = cardBadge(product);
  // 管理者が公開停止にしているか(FR-177)。公開停止の商品には、カードの操作(知らせるボタン、販売を止める、非公開にする、公開する、
  // コピーする)を出さない。お客さんに見えるかどうかを決めているのは管理者で、森びとが押しても、お客さんへの表示は変わらないためである。
  // コピーを出さないのは、公開停止の理由になった内容のまま、別の商品として公開できないようにするためである。
  // 森びとがすることは、案内の「この商品を編集する」から、内容を編集して保存することだけである。
  const hidden = product.hiddenAt !== null;
  const published = product.status === "published" && !hidden;
  const isPrivate = product.status === "archived" && !hidden;
  const name = product.name ?? "名前のない下書き";
  const url = new URL(productPagePath(product.productId), siteUrl).toString();
  // 販売を止めた商品に添える一言(FR-326)の欄に渡す値。
  const noteTarget = {
    productId: product.productId,
    productName: name,
    note: product.salesStopNote,
    noteMaxLength: SALES_STOP_NOTE_MAX_LENGTH,
    page,
    view,
  };
  return (
    <li className="border-b border-border py-3">
      <Link
        href={productEditPath(product.productId)}
        className="flex items-center gap-3 text-text no-underline"
      >
        {/* 名前がすぐ横にあるため、写真は飾りとして扱い、読み上げない。写真のない下書きは、枠だけを示す */}
        <div className="relative aspect-photo w-18 shrink-0 overflow-hidden rounded-input bg-photo">
          {product.photoPath ? (
            <Image
              src={productPhotoUrl(product.photoPath)}
              alt=""
              fill
              sizes="72px"
              className="object-cover"
            />
          ) : null}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="text-body font-bold break-words">{name}</p>
          <p className="text-note text-text-muted">
            {product.price === null
              ? "価格は未入力"
              : `¥${product.price.toLocaleString("ja-JP")}`}
            {" ・ "}
            {product.stock === null
              ? "在庫は未入力"
              : `在庫 ${product.stock.toLocaleString("ja-JP")}${product.unitLabel}`}
          </p>
          {badge ? (
            <div>
              <StatusBadge kind={PRODUCT_STATUS_BADGE[badge].kind}>
                {PRODUCT_STATUS_BADGE[badge].label}
              </StatusBadge>
            </div>
          ) : null}
        </div>
        <ChevronIcon />
      </Link>
      {hidden ? (
        <HiddenProductNotice reason={hideReason} className="mt-3">
          <p className="mt-2">
            <TextLink
              href={productEditPath(product.productId)}
              className="inline-flex min-h-11 items-center"
            >
              この商品を編集する
            </TextLink>
          </p>
        </HiddenProductNotice>
      ) : null}
      {published && product.salesStopped ? (
        <SalesStopNote {...noteTarget} />
      ) : null}
      {hidden ? null : (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {published ? (
            <>
              <ShareButton
                url={url}
                text={`${name} | 森町マルシェ`}
                fullWidth
              />
              <CopyUrlButton url={url} fullWidth />
              {product.salesStopped ? (
                <form action={setSalesStoppedAction}>
                  <input
                    type="hidden"
                    name="productId"
                    value={product.productId}
                  />
                  <input type="hidden" name="stopped" value="false" />
                  <input type="hidden" name="page" value={page} />
                  <input type="hidden" name="view" value={view} />
                  <button
                    type="submit"
                    className={buttonClass({
                      variant: "outline",
                      fullWidth: true,
                    })}
                  >
                    販売を再開する
                  </button>
                </form>
              ) : (
                <StopSalesButton {...noteTarget} />
              )}
            </>
          ) : null}
          {isPrivate ? (
            <form action={unarchiveProductAction}>
              <input type="hidden" name="productId" value={product.productId} />
              <input type="hidden" name="page" value={page} />
              <input type="hidden" name="view" value={view} />
              <button
                type="submit"
                className={buttonClass({ variant: "outline", fullWidth: true })}
              >
                公開する
              </button>
            </form>
          ) : null}
          <form action={copyProductAction}>
            <input type="hidden" name="productId" value={product.productId} />
            <button
              type="submit"
              className={buttonClass({ variant: "subtle", fullWidth: true })}
            >
              コピーする
            </button>
          </form>
          {published ? (
            <form action={archiveProductAction}>
              <input type="hidden" name="productId" value={product.productId} />
              <input type="hidden" name="page" value={page} />
              <input type="hidden" name="view" value={view} />
              <button
                type="submit"
                className={buttonClass({ variant: "subtle", fullWidth: true })}
              >
                非公開にする
              </button>
            </form>
          ) : null}
          {product.status === "draft" ? (
            <DeleteDraftButton
              productId={product.productId}
              productName={name}
              page={page}
              view={view}
            />
          ) : null}
        </div>
      )}
    </li>
  );
}

// ページ送り。ページが多いときは、最初と最後と、今のページの前後2つだけを示す。
export function Pagination({
  page,
  pageCount,
  view,
}: {
  page: number;
  pageCount: number;
  view: OwnProductsView;
}) {
  const pages = visiblePages(page, pageCount);
  return (
    <nav
      aria-label="ページ"
      className="mt-6 flex flex-wrap items-center justify-center gap-2"
    >
      {page > 1 ? (
        <Link
          href={productListPath(page - 1, view)}
          aria-label="前のページ"
          className={PAGE_LINK_CLASS}
        >
          <ChevronIcon direction="left" />
        </Link>
      ) : null}
      {pages.map((item, index) =>
        item === null ? (
          <span key={`gap-${index}`} aria-hidden="true" className="px-1">
            …
          </span>
        ) : item === page ? (
          <span
            key={item}
            aria-current="page"
            className={`${PAGE_ITEM_CLASS} border-brand bg-brand text-white`}
          >
            {item}
          </span>
        ) : (
          <Link
            key={item}
            href={productListPath(item, view)}
            className={PAGE_LINK_CLASS}
          >
            {item}
          </Link>
        ),
      )}
      {page < pageCount ? (
        <Link
          href={productListPath(page + 1, view)}
          aria-label="次のページ"
          className={PAGE_LINK_CLASS}
        >
          <ChevronIcon />
        </Link>
      ) : null}
    </nav>
  );
}

// 今のページの番号と、ほかのページへのリンクで、同じ形にする。色は、それぞれで付ける。
const PAGE_ITEM_CLASS =
  "inline-flex size-11 items-center justify-center rounded-input border font-bold no-underline";
const PAGE_LINK_CLASS = `${PAGE_ITEM_CLASS} border-border-strong bg-white text-text`;

function ChevronIcon({
  direction = "right",
}: {
  direction?: "left" | "right";
}) {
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
      <path d={direction === "right" ? "M9 6l6 6-6 6" : "M15 6l-6 6 6 6"} />
    </svg>
  );
}

// カードの札。タブの名前(非公開、下書き)と、見出し(公開停止の商品)が示している状態は、札で繰り返さない。
// 公開中の商品には、販売中、販売停止中、在庫切れを示す。非公開の商品には、公開したときに注文を受けられない理由
// (販売停止中、在庫切れ)があるときだけ、その札を示す(「公開する」を押す前に、分かるようにする)。
function cardBadge(product: ProductSummary): ProductListStatus | null {
  const status = productListStatus(product);
  if (status === "draft" || status === "hidden") {
    return null;
  }
  if (status === "archived") {
    const afterPublish = productListStatus({
      ...product,
      status: "published",
      hiddenAt: null,
    });
    return afterPublish === "selling" ? null : afterPublish;
  }
  return status;
}
