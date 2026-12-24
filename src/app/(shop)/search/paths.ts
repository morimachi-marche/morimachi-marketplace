// 検索の結果のページ(SCR-064)の URL。
export type SearchTab = "products" | "producers";

// keyword は、readSearchKeyword で整えた言葉。tab を渡さないときは、結果から、最初に開くタブを決めるページを開く。
export function searchPath(keyword: string, tab?: SearchTab, page = 1): string {
  const params = new URLSearchParams({ q: keyword });
  if (tab !== undefined) {
    params.set("tab", tab);
  }
  if (page > 1) {
    params.set("page", String(page));
  }
  return `/search?${params.toString()}`;
}
