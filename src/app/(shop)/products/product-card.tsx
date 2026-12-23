import Image from "next/image";
import Link from "next/link";

import { StatusBadge } from "@/components/status-badge";
import type { ShippingFeeSummary } from "@/modules/product";

import { productPagePath } from "./paths";
import type { ProductCardData } from "./product-cards";

// 商品のカードと、その並び。配置は、見た目の案(Issue #371)の「商品の一覧」のカードのとおり。
// 並びは、スマートフォンの幅で2列、タブレットの幅で3列、パソコンの幅で4列(globals.css の「画面の幅と列」)。

export function yen(amount: number): string {
  return `¥${amount.toLocaleString("ja-JP")}`;
}

export function ProductGrid({
  products,
  showSeller = true,
  // 最初の行の写真を、先に読み込む数(ページの最初に見える写真。LCP)。
  preloadCount = 0,
}: {
  products: readonly ProductCardData[];
  showSeller?: boolean;
  preloadCount?: number;
}) {
  return (
    <ul className="grid grid-cols-2 gap-3 tablet:grid-cols-3 tablet:gap-4 pc:grid-cols-4 pc:gap-6">
      {products.map((product, index) => (
        <li key={product.productId} className="min-w-0">
          <ProductCard
            product={product}
            showSeller={showSeller}
            preload={index < preloadCount}
          />
        </li>
      ))}
    </ul>
  );
}

export function ProductCard({
  product,
  showSeller,
  preload,
}: {
  product: ProductCardData;
  showSeller: boolean;
  preload: boolean;
}) {
  return (
    <Link
      href={productPagePath(product.productId)}
      className="flex h-full flex-col overflow-hidden rounded-card border border-border bg-white text-text no-underline hover:border-brand"
    >
      <div className="relative aspect-photo bg-photo">
        <Image
          src={product.photoUrl}
          alt=""
          fill
          preload={preload}
          sizes="(min-width: 1024px) 264px, (min-width: 600px) 33vw, 50vw"
          className="object-cover"
        />
        <div className="absolute top-2 left-2">
          {product.state === "stopped" ? (
            <StatusBadge kind="stopped">販売停止中</StatusBadge>
          ) : product.state === "soldOut" ? (
            <StatusBadge kind="soldOut">在庫切れ</StatusBadge>
          ) : product.lowStock ? (
            <StatusBadge kind="soldOut">
              残り {product.lowStock.count.toLocaleString("ja-JP")}
              {product.lowStock.unitLabel}
            </StatusBadge>
          ) : null}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-2.5">
        <p className="line-clamp-2 min-h-[3.2em] text-card font-bold break-words">
          {product.name}
        </p>
        <p className="text-right text-price font-bold">
          {yen(product.price)}{" "}
          <span className="text-note font-normal text-text-muted">税込</span>
        </p>
        <p className="flex min-h-7 items-center justify-end">
          <CardShipping shipping={product.shipping} />
        </p>
        {showSeller && product.sellerName ? (
          <div className="mt-auto flex items-center gap-2 border-t border-border pt-2">
            <span className="relative size-7 shrink-0 overflow-hidden rounded-full bg-photo-round">
              {product.sellerPhotoUrl ? (
                <Image
                  src={product.sellerPhotoUrl}
                  alt=""
                  fill
                  sizes="28px"
                  className="object-cover"
                />
              ) : null}
            </span>
            <span className="truncate text-note">{product.sellerName}</span>
          </div>
        ) : null}
      </div>
    </Link>
  );
}

// カードの送料(FR-287)。送料無料は札、ほかは文字で示す。求められないときは、何も示さない(誤った額を示さないため)。
function CardShipping({ shipping }: { shipping: ShippingFeeSummary }) {
  switch (shipping.kind) {
    case "free":
      return <StatusBadge kind="selling">送料無料</StatusBadge>;
    case "flat":
      return (
        <span className="text-note text-text-muted">
          送料 {yen(shipping.amount)}
        </span>
      );
    case "regional":
      return (
        <span className="text-note text-text-muted">
          送料 {yen(shipping.min)}
          {shipping.max > shipping.min ? "〜" : ""}
        </span>
      );
    case "pickup":
      return <span className="text-note text-text-muted">店で受け取り</span>;
    case "unknown":
      return null;
  }
}
