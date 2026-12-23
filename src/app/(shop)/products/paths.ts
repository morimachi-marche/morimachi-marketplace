// 商品の一覧(SCR-008)と、商品ページ(SCR-009)の URL。
export function productListPath(page = 1): string {
  return page > 1 ? `/products?page=${page}` : "/products";
}

export function productPagePath(productId: string): string {
  return `/products/${productId}`;
}
