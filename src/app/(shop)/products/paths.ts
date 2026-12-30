// 商品の一覧(SCR-008)、商品ページ(SCR-009)、商品の報告のページ(Issue #465)の URL。
export function productListPath(page = 1): string {
  return page > 1 ? `/products?page=${page}` : "/products";
}

export function productPagePath(productId: string): string {
  return `/products/${productId}`;
}

export function productReportPath(productId: string): string {
  return `${productPagePath(encodeURIComponent(productId))}/report`;
}
