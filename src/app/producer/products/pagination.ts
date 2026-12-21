// 商品の一覧(SCR-037)のページ送りに示すページの番号。null は、間を省いたところ。
// ページが多いときも、ページ送りが1行に収まるよう、最初と最後のページと、今のページの前後2つだけを示す。
// 間が1ページだけのときは、省く印より、そのページを示すほうが押しやすいため、省かない。
export function visiblePages(
  page: number,
  pageCount: number,
): (number | null)[] {
  const shown = new Set<number>([1, pageCount]);
  for (let item = page - 2; item <= page + 2; item += 1) {
    if (item >= 1 && item <= pageCount) {
      shown.add(item);
    }
  }
  const sorted = [...shown].sort((a, b) => a - b);
  const result: (number | null)[] = [];
  sorted.forEach((item, index) => {
    const gap = index > 0 ? item - sorted[index - 1] : 1;
    if (gap === 2) {
      result.push(item - 1);
    } else if (gap > 2) {
      result.push(null);
    }
    result.push(item);
  });
  return result;
}
