import type {
  OwnProductsView,
  ProductField,
  ProductInput,
  ProductInputError,
  PublishProductResult,
} from "@/modules/product";

// 商品の登録と更新の画面(SCR-038)のフォームの状態。
//   idle: まだ送っていない。
//   invalid: 入力に誤りがある。errors に、項目ごとの誤りが入る。保存はしていない。
//   save_failed: データベースが保存を断った(conflict、fulfillment_locked、photo_missing、invalid)。保存はしていない。
//   not_published: 下書きには保存したが、公開できなかった。publish に理由が、missing に足りない商品の項目が入る。
// input は、入れられた値である。誤りを返したときも、入れた値を入力欄に戻すために返す。
// target は、保存した商品と、保存したあとの版の番号である。下書きに保存したあとも同じフォームで続けるため、次の送信で使う。
export type ProductFormTarget = { productId: string; version: number } | null;

export type SaveFailure =
  "conflict" | "fulfillment_locked" | "photo_missing" | "invalid";

export type ProductFormState =
  | { status: "idle" }
  | {
      status: "invalid";
      errors: Partial<Record<ProductField, ProductInputError>>;
      input: ProductInput;
      target: ProductFormTarget;
      licenseConfirmed: boolean;
    }
  | {
      status: "save_failed";
      failure: SaveFailure;
      // 公開中の商品で、出品の条件を外す入力を保存しようとしたときの、足りない項目(FR-312)。
      missing: ProductField[];
      input: ProductInput;
      target: ProductFormTarget;
      licenseConfirmed: boolean;
    }
  | {
      status: "not_published";
      publish: Exclude<PublishProductResult, "published">;
      missing: ProductField[];
      input: ProductInput;
      target: ProductFormTarget;
      licenseConfirmed: boolean;
    };

export const initialProductFormState = { status: "idle" } as const;

// 商品の一覧(SCR-037)。森びとの画面のメニューの「商品」から開く。
export const PRODUCT_LIST_PATH = "/producer/products";

// 商品の一覧の、そのタブとページの URL。「公開中」のタブと1ページ目は、URL に付けない。
// extra は、操作のあとに示す結果(result と product)である。
export function productListPath(
  page: number,
  view: OwnProductsView = "published",
  extra: Record<string, string> = {},
): string {
  const params = new URLSearchParams();
  if (view !== "published") {
    params.set("view", view);
  }
  if (page > 1) {
    params.set("page", String(page));
  }
  for (const [key, value] of Object.entries(extra)) {
    params.set(key, value);
  }
  const query = params.toString();
  return query ? `${PRODUCT_LIST_PATH}?${query}` : PRODUCT_LIST_PATH;
}

// URL やフォームの値から、タブを読む。決まりにない値は、「公開中」にする。
export function readOwnProductsView(value: unknown): OwnProductsView {
  return value === "private" || value === "draft" ? value : "published";
}

// 商品の一覧で、操作のあとに示す文(?result=)。name は、操作した商品の名前(分からないときは null)。
export function productOperationMessage(
  result: unknown,
  name: string | null,
  noteMaxLength: number,
): string | null {
  const target = name ? `「${name}」の` : "";
  const subject = name ? `「${name}」を` : "商品を";
  switch (result) {
    case "private":
      return `${subject}非公開にしました。お客さんには表示されません。`;
    case "published":
      return `${subject}公開しました。`;
    case "deleted":
      return "下書きを削除しました。";
    case "stopped":
      return `${target}販売を止めました。お客さんは、この商品を注文できません。`;
    case "resumed":
      return `${target}販売を再開しました。`;
    case "note_saved":
      return `${target}お客さんへの一言を保存しました。`;
    case "note_not_stopped":
      return `${name ? `「${name}」は` : "この商品は"}販売中です。一言は、販売を止めるときに書いてください。保存していません。`;
    case "note_invalid":
      return `お客さんへの一言は、${noteMaxLength}文字までの1行で入れてください。保存していません。`;
    default:
      return null;
  }
}

export const PRODUCT_NEW_PATH = "/producer/products/new";

export function productEditPath(productId: string): string {
  return `/producer/products/${productId}`;
}

export function productPublishedPath(productId: string): string {
  return `/producer/products/${productId}/published`;
}

// 保存したあとに示す結果(?result=)。
export const PRODUCT_RESULTS = {
  draft_saved: "下書きに保存しました。お客さんには、まだ見えません。",
  saved: "変更を保存しました。",
  // 公開停止の商品を保存したあと。保存は、保存だけで、報告は「修正を報告する」で行うため、次に行うことを示す(Issue #478)。
  saved_fix_pending:
    "変更を保存しました。修正が済んだら、ページの上の「修正を報告する」を押してください。",
  fix_reported: "森町マルシェに修正を報告しました。確認をお待ちください。",
  copied:
    "商品をコピーして、新しい下書きを作りました。内容を確かめて、公開してください。",
} as const;

export type ProductResult = keyof typeof PRODUCT_RESULTS;

export function productErrorMessage(
  field: ProductField,
  error: ProductInputError,
): string {
  switch (error) {
    case "required":
      return "入力してください。";
    case "too_long":
      return "長すぎます。短くしてください。";
    case "number_invalid":
      return "半角か全角の数字で入れてください。";
    case "out_of_range":
      return outOfRangeMessage(field);
    case "choice_invalid":
      return "選び直してください。";
    case "time_invalid":
      return "時刻を選んでください。";
    case "cool_size_too_large":
      return "クール宅急便は、120 サイズまでです。";
    case "above_max_quantity":
      return "1回の注文で買える数の上限より、大きい数です。上限以下の数にするか、上限を空にしてください。";
    case "above_price":
      return "価格より大きい額です。価格以下の額にしてください。";
  }
}

// 範囲の文。範囲は、モジュールとデータベースの決まり(products の check)と同じにする。
function outOfRangeMessage(field: ProductField): string {
  switch (field) {
    case "photoPaths":
      return "写真は、8枚までにしてください。";
    case "price":
      return "50円から9,999,999円までで入れてください。";
    case "stock":
      return "0から99,999までで入れてください。";
    case "maxQuantity":
      return "1から99までで入れてください。";
    case "flatShippingFee":
      return "1円から99,999円までで入れてください。";
    case "freeShippingMinQuantity":
      return "2から99までで入れてください。";
    case "returnFee":
      return "0円から、価格までの額で入れてください。";
    case "deliveryDays":
      return "1日から30日までで入れてください。";
    case "preparationDays":
      return "店頭で渡す商品は0日から、発送する商品は1日から、27日までで入れてください。";
    case "cancellationFeePercent":
      return "0%から100%までで入れてください。";
    default:
      return "入れられる範囲を超えています。";
  }
}

// 公開に足りない項目を、欄の下に示す文。選ぶ項目は、選ぶように示す。
export function missingMessage(field: ProductField): string {
  switch (field) {
    case "photoPaths":
      return "公開するには、写真を1枚以上入れてください。";
    case "taxRate":
    case "fulfillmentMethod":
    case "shippingFeeType":
    case "acceptsBuyerReturns":
    case "regionalSize":
    case "sameDayOrderDeadline":
      return "公開するには、選んでください。";
    default:
      return "公開するには、入力してください。";
  }
}

// 購入者が見る商品ページ(SCR-009)の URL のパス。ページは「商品の一覧と商品ページ」の作業で作る。
export function productPagePath(productId: string): string {
  return `/products/${productId}`;
}

// すべての公開停止について、修正の報告が済み、森町マルシェの確認を待っているか(Issue #478)。
// 済んでいる間は、報告を求める文とボタンを出さない(報告が、まだ済んでいないように見えるため)。
// 森町マルシェが、修正が済んでいないことを伝えたときと、公開停止を追加したときは、まだ報告していない理由があるため、false に戻る。
// 公開停止の記録を読めなかったとき(空)は、false である。
export function isFixReported(
  hides: readonly { fixReportedAt: string | null }[],
): boolean {
  return hides.length > 0 && hides.every((hide) => hide.fixReportedAt !== null);
}
