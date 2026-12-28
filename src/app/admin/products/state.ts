// 管理者の「商品」のページ(SCR-049)の、道と、画面に示す文。

export const ADMIN_PRODUCTS_PATH = "/admin/products";

// 商品の一覧。keyword は、商品の名前でさがす言葉。producerId は、この森びとの商品だけにするとき。page は 1 から数える。
export function adminProductsPath(
  query: { keyword?: string; producerId?: string; page?: number } = {},
): string {
  const params = new URLSearchParams();
  if (query.keyword) {
    params.set("q", query.keyword);
  }
  if (query.producerId) {
    params.set("producer", query.producerId);
  }
  if (query.page && query.page > 1) {
    params.set("page", String(query.page));
  }
  const search = params.toString();
  return search ? `${ADMIN_PRODUCTS_PATH}?${search}` : ADMIN_PRODUCTS_PATH;
}

// 商品の詳細(公開停止にする、解除する操作の入口と、記録)。
export function adminProductPath(productId: string): string {
  return `${ADMIN_PRODUCTS_PATH}/${productId}`;
}

// 商品の内容を、お客さんと同じ表示で確かめるページ。
export function adminProductPreviewPath(productId: string): string {
  return `${adminProductPath(productId)}/preview`;
}

// 商品を公開停止にする前と、公開停止を解除する前の、理由を入れるページ(FR-177、FR-221)。
export function adminProductHidePath(productId: string): string {
  return `${adminProductPath(productId)}/visibility/hide`;
}

export function adminProductUnhidePath(productId: string): string {
  return `${adminProductPath(productId)}/visibility/unhide`;
}

// さがす欄に入れた文字から、商品の id を読む。商品ページのアドレス(…/products/<id>)か、id そのものを貼ったときに返す。
// 苦情に書かれた商品ページのアドレスを、そのまま貼って開けるようにするためである。どちらでもないときは、null を返す。
export function productIdFromSearchInput(input: string): string | null {
  const value = input.trim();
  const match =
    /^(?:https?:\/\/[^\s/]+)?\/products\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[/?#]\S*)?$/i.exec(
      value,
    ) ??
    /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(
      value,
    );
  return match ? match[1].toLowerCase() : null;
}

// 理由のフォームの状態。変えたときと、相手の状態が違ったときは、詳細のページへ移るため、状態は返さない。
//   idle: まだ送っていない。
//   invalid_reason: 理由が空か、長すぎる。reason は、入れられた値である。入れた値を入力欄に戻すために返す。
export type ProductHideFormState =
  { status: "idle" } | { status: "invalid_reason"; reason: string };

export const initialProductHideFormState: ProductHideFormState = {
  status: "idle",
};

export const PRODUCT_HIDE_MESSAGES = {
  reason_required: "理由を入力してください。",
  reason_too_long: "長すぎます。短くしてください。",
  not_found: "この商品は見つかりません。",
  archived:
    "森びとが非公開にしている商品は、お客さんに表示されていないため、公開停止にできません。",
  removed:
    "役割が外れた森びとの商品は、お客さんが開けないため、公開停止にできません。",
} as const;

// 詳細のページに戻ったときに示す結果(?result=)。
//   hidden: 商品を公開停止にした(FR-177)。already_hidden: すでに公開停止だったため、何も変えなかった。
//   unhidden: 公開停止を解除した(FR-183)。not_hidden: 公開停止でなかったため、何も変えなかった。
//   not_published、removed: 公開停止にできない商品のため、何も変えなかった。
export const ADMIN_PRODUCT_RESULTS = {
  hidden: "商品を公開停止にしました。森びとには、理由をメールで知らせます。",
  already_hidden: "この商品は、すでに公開停止のため、何も変えていません。",
  unhidden:
    "商品の公開停止を解除しました。森びとには、理由をメールで知らせます。",
  not_hidden: "この商品は、公開停止ではないため、何も変えていません。",
  not_published: PRODUCT_HIDE_MESSAGES.archived,
  removed: PRODUCT_HIDE_MESSAGES.removed,
} as const;
