import Image from "next/image";
import Link from "next/link";

import { buttonClass } from "@/components/button";
import { Notice } from "@/components/notice";
import { CopyUrlButton, ShareButton } from "@/components/share-button";
import { StatusBadge, type StatusBadgeKind } from "@/components/status-badge";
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
import { SalesStopNote, StopSalesButton } from "./sales-stop-note";
import {
  PRODUCT_LIST_PATH,
  PRODUCT_NEW_PATH,
  productEditPath,
  productListPath,
  productPagePath,
} from "./state";

// 商品の一覧(SCR-037)の画面の中身、カード、ページ送り。

const STATUS: Record<
  ProductListStatus,
  { kind: StatusBadgeKind; label: string }
> = {
  draft: { kind: "preparing", label: "下書き" },
  archived: { kind: "archived", label: "保管中" },
  hidden: { kind: "stopped", label: "公開停止" },
  selling: { kind: "selling", label: "販売中" },
  stopped: { kind: "stopped", label: "販売停止中" },
  soldOut: { kind: "soldOut", label: "在庫切れ" },
};

// 商品の一覧の画面の中身。ページ(page.tsx)が読んだ値を受け取って示すだけにする(作業環境で、ログインなしに画面を確かめるため)。
export function ProductListView({
  products,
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
  products: ProductSummary[];
  // 管理者が公開停止にした商品の、理由(FR-180)。商品の id ごと。公開停止の商品がないときは、空である。
  hideReasons: Record<string, string>;
  // 表示ごとの商品の数。
  counts: Record<OwnProductsView, number>;
  // ふだんの表示(下書きと公開した商品)か、保管中の商品だけか(FR-324)。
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

      <ViewTabs view={view} counts={counts} />

      {total === 0 ? (
        <p className="mt-6">
          {view === "archived"
            ? "保管中の商品はありません。"
            : counts.archived > 0
              ? "公開中と下書きの商品はありません。"
              : "商品は、まだありません。「商品を登録する」から登録してください。"}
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

// ふだんの表示と、保管中の商品だけの表示を切り替えるタブ。どちらにも件数を示し、保管中の商品があることに気づけるようにする。
function ViewTabs({
  view,
  counts,
}: {
  view: OwnProductsView;
  counts: Record<OwnProductsView, number>;
}) {
  const tabs: { view: OwnProductsView; label: string }[] = [
    { view: "active", label: "公開中・下書き" },
    { view: "archived", label: "保管中" },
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
  const status = productListStatus(product);
  const published = product.status === "published";
  // 管理者が公開停止にしているか(FR-177)。公開停止の商品は、お客さんが商品ページを開けないため、知らせるボタンを出さない。
  const hidden = product.hiddenAt !== null;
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
          <div>
            <StatusBadge kind={STATUS[status].kind}>
              {STATUS[status].label}
            </StatusBadge>
          </div>
        </div>
        <ChevronIcon />
      </Link>
      {hidden ? (
        <HiddenProductNotice reason={hideReason} className="mt-3">
          {product.status === "archived" ? null : (
            <p className="mt-2">
              <TextLink
                href={productEditPath(product.productId)}
                className="inline-flex min-h-11 items-center"
              >
                この商品を編集する
              </TextLink>
            </p>
          )}
        </HiddenProductNotice>
      ) : null}
      {published && product.salesStopped ? (
        <SalesStopNote {...noteTarget} />
      ) : null}
      <div className="mt-3 grid grid-cols-2 gap-2">
        {published ? (
          <>
            {hidden ? null : (
              <>
                <ShareButton
                  url={url}
                  text={`${name} | 森町マルシェ`}
                  fullWidth
                />
                <CopyUrlButton url={url} fullWidth />
              </>
            )}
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
        {product.status === "archived" ? (
          <form action={unarchiveProductAction}>
            <input type="hidden" name="productId" value={product.productId} />
            <input type="hidden" name="page" value={page} />
            <input type="hidden" name="view" value={view} />
            <button
              type="submit"
              className={buttonClass({ variant: "outline", fullWidth: true })}
            >
              保管を解除する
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
              保管中に移す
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
