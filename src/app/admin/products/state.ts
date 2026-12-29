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

// ダッシュボード(SCR-046)の件数から開いたときの、「商品管理」のページ(?filter=)。件数に入っている商品だけを並べる
// (ダッシュボードの件数と、開いた先に並ぶ数を、同じにするため。森びとの一覧の ?filter=payments_stopped と同じ形)。
//   unchecked: 新しく公開した商品のうち、まだ確認していないもの。
//   edited: 気づいた点を伝えたあとに、森びとが編集した商品。
export type AdminProductsFilter = "unchecked" | "edited";

export const ADMIN_UNCHECKED_PRODUCTS_PATH = `${ADMIN_PRODUCTS_PATH}?filter=unchecked`;
export const ADMIN_EDITED_PRODUCTS_PATH = `${ADMIN_PRODUCTS_PATH}?filter=edited`;

export function readAdminProductsFilter(
  value: string | string[] | undefined,
): AdminProductsFilter | null {
  return value === "unchecked" || value === "edited" ? value : null;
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
//   hide_changed: 解除のページを開いたあとに、解除され、もう一度公開停止になっていたため、解除しなかった(Issue #490)。
//   not_published、removed: 公開停止にできない商品のため、何も変えなかった。
export const ADMIN_PRODUCT_RESULTS = {
  hidden: "商品を公開停止にしました。森びとには、理由をメールで知らせます。",
  already_hidden: "この商品は、すでに公開停止のため、何も変えていません。",
  unhidden:
    "商品の公開停止を解除しました。森びとには、理由をメールで知らせます。",
  not_hidden: "この商品は、公開停止ではないため、何も変えていません。",
  hide_changed:
    "この商品は、解除の画面を開いたあとに、もう一度公開停止になったため、解除していません。今の理由を確かめてください。",
  not_published: PRODUCT_HIDE_MESSAGES.archived,
  removed: PRODUCT_HIDE_MESSAGES.removed,
} as const;

// 気づいた点を森びとに伝えるフォームの状態(Issue #466)。伝えたときと、相手の状態が違ったときは、詳細のページへ移るため、状態は返さない。
//   idle: まだ送っていない。
//   invalid_body: 内容が空か、長すぎる。
export type ProductNoteFormState =
  { status: "idle" } | { status: "invalid_body" };

export const initialProductNoteFormState: ProductNoteFormState = {
  status: "idle",
};

export const PRODUCT_NOTE_MESSAGES = {
  body_required: "内容を入力してください。",
  body_too_long: "長すぎます。短くしてください。",
} as const;

// 商品の確認と、気づいた点の操作のあとに示す結果(?result=)。
//   checked: 確認済みにした。already_checked: すでに確認済みだったため、何も変えなかった。
//   note_sent: 気づいた点を伝えた。note_already_open: 終えていない気づいた点があるため、伝えなかった。
//   note_unavailable: お客さんに表示されていない商品のため、伝えなかった。
//   note_closed: 気づいた点を終えた。note_not_open: その気づいた点は、すでに終えていたため、何も変えなかった。
export const ADMIN_PRODUCT_CHECK_RESULTS = {
  checked: "商品を確認済みにしました。",
  already_checked: "この商品は、すでに確認済みのため、何も変えていません。",
  note_sent:
    "気づいた点を、森びとに伝えました。森びとには、メールと、森びとの画面で知らせます。",
  note_already_open:
    "この商品には、すでに気づいた点を伝えています。「確認した」を押して終えてから、伝えてください。",
  note_unavailable:
    "この商品は、お客さんに表示されていないため、気づいた点を伝えられません。",
  note_closed: "気づいた点の確認を終えました。森びとの画面の案内は、消えます。",
  note_not_open:
    "この気づいた点は、すでに確認を終えているため、何も変えていません。今の状態を、ご確認ください。",
} as const;

export function adminProductCheckMessage(
  result: string | string[] | undefined,
): string | null {
  return typeof result === "string" &&
    Object.hasOwn(ADMIN_PRODUCT_CHECK_RESULTS, result)
    ? ADMIN_PRODUCT_CHECK_RESULTS[
        result as keyof typeof ADMIN_PRODUCT_CHECK_RESULTS
      ]
    : null;
}
