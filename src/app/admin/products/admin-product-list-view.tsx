import Image from "next/image";
import Link from "next/link";

import { buttonClass } from "@/components/button";
import { INPUT_CLASS } from "@/components/field";
import { Notice } from "@/components/notice";
import { PageNav } from "@/components/page-nav";
import { StatusBadge, type StatusBadgeKind } from "@/components/status-badge";
import { BackLink, TextLink } from "@/components/text-link";
import type {
  AdminProductReport,
  AdminProductSummary,
  NotedProduct,
  UncheckedProduct,
} from "@/modules/product";

import { formatAdminDateTime } from "../date-time";
import { producerNameText } from "../producer-identity";
import { AdminReport } from "./admin-product-reports";
import {
  ADMIN_PRODUCTS_PATH,
  adminProductPath,
  adminProductsPath,
} from "./state";

// 商品が、お客さんにどう見えているかを示す札。
// 公開停止(管理者が止めた)を先に示す。非公開は、森びとが自分で下げた商品である。
export function adminProductBadge(product: {
  hiddenAt: string | null;
  status: "published" | "archived";
  producerRemoved: boolean;
  salesStopped: boolean;
  stock: number;
}): { kind: StatusBadgeKind; label: string } {
  if (product.hiddenAt) {
    return { kind: "stopped", label: "公開停止" };
  }
  if (product.producerRemoved) {
    return { kind: "archived", label: "役割が外れた森びとの商品" };
  }
  if (product.status === "archived") {
    return { kind: "archived", label: "非公開" };
  }
  if (product.salesStopped) {
    return { kind: "soldOut", label: "販売停止中" };
  }
  if (product.stock === 0) {
    return { kind: "soldOut", label: "在庫切れ" };
  }
  return { kind: "selling", label: "販売中" };
}

// 管理者の「商品管理」のページ(SCR-049)の中身。ページ(page.tsx)が読んだ値を受け取って示すだけにする
// (作業環境で、ログインなしに画面を確かめるため)。
// いちばん上に、お客さんからの報告で、対応が要る商品を並べる(Issue #465)。安全に関わる報告を、放置しないためである。
// 次に、新しく公開した商品のうち、まだ確認していないものを並べる(Issue #466)。表示の誤りは、公開した直後に見つけるのが、
// いちばん被害が小さいためである。次に、気づいた点を伝えた商品を並べ、森びとがそのあとに編集した商品が分かるようにする。
// その下に、管理者が公開停止にしている商品を並べる。森びとが修正した商品を、放置せずに確かめて解除するためである。
// 下に、商品をさがす欄と、その結果を並べる。苦情を受けた商品に、名前か、商品ページのアドレスで、すぐたどり着くためである。
// 商品の並びは、言葉を入れてさがしたときと、森びとの詳細から移ってきたときだけ出す。開いたときに、問題のない商品を並べると、
// 対応が要る商品が目立たなくなるためである。
export function AdminProductListView({
  reported,
  unchecked,
  noted,
  message,
  hidden,
  hides,
  products,
  total,
  page,
  pageCount,
  keyword,
  keywordError,
  producer,
  photoUrl,
}: {
  // お客さんからの報告で、対応が要る商品と、その報告。
  reported: Reported;
  // 新しく公開した商品のうち、まだ確認していないもの(公開した日時の古い順)と、全体の件数。
  unchecked: Unchecked;
  // 気づいた点を伝えて、まだ終えていない商品(森びとが編集したものが先)と、全体の件数。
  noted: Noted;
  // 確認と、気づいた点の操作のあとに示す文。
  message: string | null;
  // 管理者が公開停止にしている商品(公開停止にした日時の新しい順)。
  hidden: AdminProductSummary[];
  // 公開停止にしている商品の、解除していない公開停止(商品の id ごと。公開停止にした順)。
  hides: OpenHidesByProduct;
  // さがした結果の、このページの商品と、全体の件数。
  products: AdminProductSummary[];
  total: number;
  page: number;
  pageCount: number;
  // さがす欄に入れた言葉。入れていないときは空。
  keyword: string;
  // 言葉が長すぎる、多すぎるときの文。
  keywordError: string | null;
  // 森びとの詳細から移ってきたときの、その森びと。
  producer: { id: string; name: string } | null;
  photoUrl: (path: string) => string;
}) {
  const hrefs = Array.from({ length: pageCount }, (_, index) =>
    adminProductsPath({
      keyword,
      producerId: producer?.id,
      page: index + 1,
    }),
  );
  return (
    <>
      <h1 className="font-heading text-title">商品管理</h1>
      {message ? (
        <p
          role="status"
          className="mt-6 rounded-input border border-brand bg-brand-surface p-3"
        >
          {message}
        </p>
      ) : null}

      <ReportedSection reported={reported} photoUrl={photoUrl} />
      <UncheckedSection unchecked={unchecked} photoUrl={photoUrl} />
      <NotedSection noted={noted} photoUrl={photoUrl} />

      <section aria-labelledby="hidden-heading" className="mt-10">
        <h2 id="hidden-heading" className="font-heading text-heading">
          公開停止にしている商品
        </h2>
        {hidden.length === 0 ? (
          <p className="mt-4">公開停止にしている商品はありません。</p>
        ) : (
          <>
            <p className="mt-4">
              森びとが内容を修正したら、確かめてから、公開停止を解除してください。
            </p>
            <HiddenProductList
              label="公開停止にしている商品"
              products={hidden}
              hides={hides}
              photoUrl={photoUrl}
            />
          </>
        )}
      </section>

      <section aria-labelledby="search-heading" className="mt-10">
        <h2 id="search-heading" className="font-heading text-heading">
          商品をさがす
        </h2>
        <form
          action={ADMIN_PRODUCTS_PATH}
          method="get"
          role="search"
          className="mt-4 flex flex-col gap-2"
        >
          {producer ? (
            <input type="hidden" name="producer" value={producer.id} />
          ) : null}
          <label htmlFor="admin-product-search" className="font-bold">
            商品の名前か、商品ページのアドレス
          </label>
          <p
            id="admin-product-search-hint"
            className="text-note text-text-muted"
          >
            お客さんから知らされた商品ページのアドレスを、そのまま貼り付けると、その商品が開きます。
          </p>
          <input
            id="admin-product-search"
            name="q"
            type="search"
            defaultValue={keyword}
            aria-describedby="admin-product-search-hint"
            className={INPUT_CLASS}
          />
          {keywordError ? (
            <p role="alert" className="text-note text-error">
              {keywordError}
            </p>
          ) : null}
          <button type="submit" className={buttonClass({ fullWidth: true })}>
            さがす
          </button>
        </form>

        {producer ? (
          <p className="mt-6">
            森びと「{producer.name}」の商品だけを表示しています。{" "}
            <TextLink href={adminProductsPath({ keyword })}>
              すべての森びとの商品を表示する
            </TextLink>
          </p>
        ) : null}

        {!keyword && !producer ? null : total === 0 ? (
          <p className="mt-6">
            {keyword
              ? `「${keyword}」に合う商品は、見つかりませんでした。`
              : "この森びとが公開した商品は、まだありません。"}
          </p>
        ) : (
          <>
            <p className="mt-6 text-note text-text-muted">
              {keyword ? `「${keyword}」に合う商品: ` : ""}全{total}件
            </p>
            <ul aria-label="商品" className="mt-2 border-t border-border">
              {products.map((product) => (
                <li
                  key={product.productId}
                  className="border-b border-border py-3"
                >
                  <ProductRow
                    product={product}
                    photoUrl={photoUrl}
                    badge={adminProductBadge(product)}
                  />
                </li>
              ))}
            </ul>
            <PageNav page={page} hrefs={hrefs} />
          </>
        )}
      </section>
    </>
  );
}

// 商品の id ごとの、解除していない公開停止(公開停止にした順)。
export type OpenHidesByProduct = Record<
  string,
  {
    recordId: string;
    reason: string;
    hiddenAt: string;
    fixReportedAt: string | null;
  }[]
>;

type Unchecked = { products: UncheckedProduct[]; total: number };
// reports は、products の商品の、対応が要る報告(新しい順)。
type Reported = {
  products: AdminProductSummary[];
  total: number;
  reports: AdminProductReport[];
};
type Noted = { products: NotedProduct[]; total: number };

// ダッシュボード(SCR-046)の件数から開いたときの、「商品管理」のページの中身(?filter=)。件数に入っている商品だけを並べる。
// ダッシュボードの件数と、ここに並ぶ数を、同じにするためである(森びとの一覧の、止まっている森びとだけの表示と同じ形)。
// すべての並びと、さがす欄は、「商品管理のすべてを見る」から開く。
export function AdminProductFilteredView(
  props: { photoUrl: (path: string) => string } & (
    | { filter: "unchecked"; unchecked: Unchecked }
    | { filter: "edited"; noted: Noted }
    | { filter: "reported"; reported: Reported }
    // 修正の報告があった商品(Issue #478)。reported は、報告の古い順。hides は、その商品の、解除していない公開停止。
    | {
        filter: "fix_reported";
        reported: { products: AdminProductSummary[]; total: number };
        hides: OpenHidesByProduct;
      }
  ),
) {
  return (
    <>
      <h1 className="font-heading text-title">商品管理</h1>
      <p className="mt-4">
        <BackLink href={ADMIN_PRODUCTS_PATH}>商品管理のすべてを見る</BackLink>
      </p>
      {props.filter === "unchecked" ? (
        <UncheckedSection
          unchecked={props.unchecked}
          photoUrl={props.photoUrl}
        />
      ) : props.filter === "reported" ? (
        <ReportedSection reported={props.reported} photoUrl={props.photoUrl} />
      ) : props.filter === "fix_reported" ? (
        <section aria-labelledby="fix-reported-heading" className="mt-8">
          <h2 id="fix-reported-heading" className="font-heading text-heading">
            公開停止の修正の報告があった商品(
            {props.reported.total.toLocaleString("ja-JP")})
          </h2>
          {props.reported.total === 0 ? (
            <p className="mt-4">修正の報告があった商品はありません。</p>
          ) : (
            <>
              <p className="mt-4">
                商品を開いて、内容を確かめてから、公開停止を解除するか、修正が済んでいないことを伝えてください。
              </p>
              <HiddenProductList
                label="公開停止の修正の報告があった商品"
                products={props.reported.products}
                hides={props.hides}
                photoUrl={props.photoUrl}
              />
              <MoreCount
                total={props.reported.total}
                shown={props.reported.products.length}
              />
            </>
          )}
        </section>
      ) : (
        <NotedSection
          noted={props.noted}
          photoUrl={props.photoUrl}
          onlyEdited
        />
      )}
    </>
  );
}

// お客さんからの報告で、対応が要る商品の並び(Issue #465)。安全に関わる報告がある商品を先に、報告の古い順に並べる。
// 並べる報告は、安全に関わるものと、森びとが期限までに答えなかったものである。商品ごとに、報告と、森びとの答えを示す。
function ReportedSection({
  reported,
  photoUrl,
}: {
  reported: Reported;
  photoUrl: (path: string) => string;
}) {
  return (
    <section aria-labelledby="reported-heading" className="mt-8">
      <h2 id="reported-heading" className="font-heading text-heading">
        対応が要る商品({reported.total.toLocaleString("ja-JP")})
      </h2>
      {reported.total === 0 ? (
        <p className="mt-4">対応が要る商品はありません。</p>
      ) : (
        <>
          <p className="mt-4">
            お客さんからの報告のうち、安全に関わるものと、森びとが期限までに答えなかったものです。商品を開いて、内容を確かめ、対応を終えたら、「対応済み」を押してください。
          </p>
          <ul aria-label="対応が要る商品" className="mt-4 space-y-3">
            {reported.products.map((product) => (
              <li
                key={product.productId}
                className="rounded-card border border-border p-3"
              >
                <ProductRow
                  product={product}
                  photoUrl={photoUrl}
                  badge={adminProductBadge(product)}
                />
                <ul className="mt-3 space-y-3">
                  {reported.reports
                    .filter((report) => report.productId === product.productId)
                    .map((report) => (
                      <li
                        key={report.reportId}
                        className="border-t border-border pt-3"
                      >
                        <AdminReport report={report} />
                      </li>
                    ))}
                </ul>
              </li>
            ))}
          </ul>
          <MoreCount total={reported.total} shown={reported.products.length} />
        </>
      )}
    </section>
  );
}

// 新しく公開した商品のうち、まだ確認していないものの並び(FR-349)。
function UncheckedSection({
  unchecked,
  photoUrl,
}: {
  unchecked: Unchecked;
  photoUrl: (path: string) => string;
}) {
  return (
    <section aria-labelledby="unchecked-heading" className="mt-8">
      <h2 id="unchecked-heading" className="font-heading text-heading">
        新しく公開した商品({unchecked.total.toLocaleString("ja-JP")})
      </h2>
      {unchecked.total === 0 ? (
        <p className="mt-4">まだ確認していない商品はありません。</p>
      ) : (
        <>
          <p className="mt-4">
            商品を開いて、内容を確かめたら、「確認した」を押してください。気づいた点は、森びとに伝えられます。
          </p>
          <ul
            aria-label="新しく公開した商品"
            className="mt-4 border-t border-border"
          >
            {unchecked.products.map((product) => (
              <li
                key={product.productId}
                className="border-b border-border py-3"
              >
                <ProductRow
                  product={product}
                  photoUrl={photoUrl}
                  note={`公開した日時: ${formatAdminDateTime(product.publishedAt)}`}
                />
              </li>
            ))}
          </ul>
          <MoreCount
            total={unchecked.total}
            shown={unchecked.products.length}
          />
        </>
      )}
    </section>
  );
}

// 気づいた点を伝えて、確認を終えていない商品の並び(FR-352)。森びとが、伝えたあとに編集した商品を、先に並べる。
// onlyEdited のときは、森びとが編集した商品だけを受け取り、見出しで、そのことを示す(ダッシュボードの件数から開いたとき)。
function NotedSection({
  noted,
  photoUrl,
  onlyEdited = false,
}: {
  noted: Noted;
  photoUrl: (path: string) => string;
  onlyEdited?: boolean;
}) {
  return (
    <section
      aria-labelledby="noted-heading"
      className={onlyEdited ? "mt-8" : "mt-10"}
    >
      <h2 id="noted-heading" className="font-heading text-heading">
        {onlyEdited
          ? "気づいた点を伝えたあとに、森びとが編集した商品"
          : "気づいた点を伝えた商品"}
        ({noted.total.toLocaleString("ja-JP")})
      </h2>
      {noted.total === 0 ? (
        <p className="mt-4">
          {onlyEdited
            ? "気づいた点を伝えたあとに、森びとが編集した商品はありません。"
            : "気づいた点を伝えて、確認を待っている商品はありません。"}
        </p>
      ) : (
        <>
          <p className="mt-4">
            {onlyEdited
              ? "内容を確かめて、「確認した」を押してください。修正するかどうかは、森びとが決めます。"
              : "森びとが編集したら、内容を確かめて、「確認した」を押してください。修正するかどうかは、森びとが決めます。修正しなかったときも、「確認した」で終えられます。"}
          </p>
          <ul aria-label="気づいた点を伝えた商品" className="mt-4 space-y-3">
            {noted.products.map((product) => (
              <li
                key={product.productId}
                className="rounded-card border border-border p-3"
              >
                <ProductRow
                  product={product}
                  photoUrl={photoUrl}
                  badge={adminProductBadge(product)}
                />
                {product.editedAt ? (
                  <Notice kind="info" role="note" className="mt-3">
                    森びとが、伝えたあとに編集しました(
                    {formatAdminDateTime(product.editedAt)})
                  </Notice>
                ) : null}
                <dl className="mt-3 space-y-2">
                  <div>
                    <dt className="text-note text-text-muted">伝えた日時</dt>
                    <dd>{formatAdminDateTime(product.sentAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-note text-text-muted">伝えた内容</dt>
                    <dd className="break-all whitespace-pre-wrap">
                      {product.body}
                    </dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
          <MoreCount total={noted.total} shown={noted.products.length} />
        </>
      )}
    </section>
  );
}

// 並べた件数より多いときに、残りの件数を示す。確認して減らすと、続きが並ぶ。
function MoreCount({ total, shown }: { total: number; shown: number }) {
  return total > shown ? (
    <p className="mt-3 text-note text-text-muted">
      ほかに {(total - shown).toLocaleString("ja-JP")}
      件あります。確認を終えると、続きが表示されます。
    </p>
  ) : null;
}

// 公開停止にしている商品の並び(FR-348)。「公開停止にしている商品」と、修正の報告があった商品だけの表示で、同じ形で使う。
function HiddenProductList({
  label,
  products,
  hides,
  photoUrl,
}: {
  label: string;
  products: AdminProductSummary[];
  hides: OpenHidesByProduct;
  photoUrl: (path: string) => string;
}) {
  return (
    <ul aria-label={label} className="mt-4 space-y-3">
      {products.map((product) => (
        <li
          key={product.productId}
          className="rounded-card border border-border p-3"
        >
          <ProductRow
            product={product}
            photoUrl={photoUrl}
            badge={adminProductBadge(product)}
          />
          {product.editedAt ? (
            <Notice kind="info" role="note" className="mt-3">
              森びとが、公開停止のあとに編集しました(
              {formatAdminDateTime(product.editedAt)})
            </Notice>
          ) : null}
          <OpenHides hides={hides[product.productId] ?? []} />
        </li>
      ))}
    </ul>
  );
}

// 公開停止にしている商品の、解除していない公開停止(FR-348)。1件ごとに、公開停止にした日時と理由を示す。
// 修正の報告がある商品には、札と、最後に報告した日時を、商品ごとに1つだけ示す(Issue #478)。
function OpenHides({ hides }: { hides: OpenHidesByProduct[string] }) {
  const lastReportedAt = hides
    .map((hide) => hide.fixReportedAt)
    .filter((value) => value !== null)
    .sort()
    .at(-1);
  return (
    <>
      {lastReportedAt ? (
        <p className="mt-3">
          <span className="inline-flex items-center rounded-full border border-warning bg-warning-surface px-3 py-0.5 text-note leading-normal font-bold text-warning">
            修正の報告があります
          </span>
          <span className="mt-1 block text-card text-text-muted">
            最後に報告した日時: {formatAdminDateTime(lastReportedAt)}
          </span>
        </p>
      ) : null}
      <p className="mt-3 font-bold">
        解除していない公開停止({hides.length.toLocaleString("ja-JP")}件)
      </p>
      <ul className="mt-2 space-y-2">
        {hides.map((hide) => (
          <li key={hide.recordId} className="border-t border-border pt-2">
            <p className="text-note text-text-muted">
              {formatAdminDateTime(hide.hiddenAt)}
            </p>
            <p className="break-words whitespace-pre-wrap">{hide.reason}</p>
          </li>
        ))}
      </ul>
    </>
  );
}

// 商品の1件。行の全体を押すと、商品の詳細(確認する、気づいた点を伝える、公開停止にする、解除する操作の入口)へ移る。
// badge は、お客さんにどう見えているかを示す札。新しく公開した商品の並びでは、どれも表示されている商品のため、渡さない。
// note は、札の代わりに示す1行(公開した日時)。
function ProductRow({
  product,
  photoUrl,
  badge,
  note,
}: {
  product: {
    productId: string;
    name: string;
    photoPath: string | null;
    producerName: string | null;
  };
  photoUrl: (path: string) => string;
  badge?: { kind: StatusBadgeKind; label: string };
  note?: string;
}) {
  return (
    <Link
      href={adminProductPath(product.productId)}
      className="flex items-center gap-3 text-text no-underline"
    >
      {/* 名前がすぐ横にあるため、写真は飾りとして扱い、読み上げない */}
      <div className="relative aspect-photo w-18 shrink-0 overflow-hidden rounded-input bg-photo">
        {product.photoPath ? (
          <Image
            src={photoUrl(product.photoPath)}
            alt=""
            fill
            sizes="72px"
            className="object-cover"
          />
        ) : null}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-body font-bold break-words">{product.name}</p>
        <p className="text-note break-words text-text-muted">
          森びと: {producerNameText(product.producerName)}
        </p>
        {badge ? (
          <div>
            <StatusBadge kind={badge.kind}>{badge.label}</StatusBadge>
          </div>
        ) : null}
        {note ? <p className="text-note text-text-muted">{note}</p> : null}
      </div>
      <ChevronIcon />
    </Link>
  );
}

function ChevronIcon() {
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
      className="shrink-0 text-text-muted"
    >
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}
