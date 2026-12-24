// 森びとの一覧(SCR-063)の URL。
export function producerListPath(page = 1): string {
  return page > 1 ? `/producers?page=${page}` : "/producers";
}
