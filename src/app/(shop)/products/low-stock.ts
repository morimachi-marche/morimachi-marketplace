// 在庫がこの数以下の、今買える商品に、残りの数を示す(FR-034)。
// 商品のカードの「残り」の札と、商品ページの在庫の表示で、同じ値を使う(場所によって境目が違うと、一覧と商品ページで、表示が食い違うため)。
// ブラウザで動く部品からも読めるように、サーバーだけの処理を読み込まないファイルに置く。
export const LOW_STOCK_MAX = 5;

// 残りの数を示す在庫か。
export function isLowStock(stock: number): boolean {
  return stock <= LOW_STOCK_MAX;
}
