import { normalizeNewlines } from "@/lib/newlines";
import type { ProductField, ProductInput } from "@/modules/product";

// 商品の登録と更新の画面(SCR-038)の、欄の名前と、送ったあとにまだ直していない誤りを求める処理。

type VisibleField = { field: ProductField; id: string; label: string };

// 今、画面に出ている欄を、画面の並びの順に返す。誤りにならない欄(チェックなど)は入れない。
export function visibleProductFields(values: ProductInput): VisibleField[] {
  const isShipping = values.fulfillmentMethod === "shipping";
  const isPickup = values.fulfillmentMethod === "pickup";
  const hasPreparationDays =
    isPickup || (isShipping && values.acceptsDeliveryDate === "on");
  const fields: [ProductField, boolean][] = [
    ["photoPaths", true],
    ["name", true],
    ["description", true],
    ["unitLabel", true],
    ["stock", true],
    ["fulfillmentMethod", true],
    ["shippingFeeType", isShipping],
    ["flatShippingFee", isShipping && values.shippingFeeType === "flat"],
    ["regionalSize", isShipping && values.shippingFeeType === "regional"],
    [
      "freeShippingMinQuantity",
      isShipping &&
        (values.shippingFeeType === "flat" ||
          values.shippingFeeType === "regional"),
    ],
    ["maxQuantity", true],
    ["deliveryDays", isShipping],
    ["pickupPlace", isPickup],
    ["preparationDays", hasPreparationDays],
    [
      "sameDayOrderDeadline",
      isPickup && parseInteger(values.preparationDays) === 0,
    ],
    ["cancellationFeePercent", isPickup],
    ["acceptsBuyerReturns", true],
    ["returnFee", hasReturnFeeField(values)],
    ["taxRate", true],
    ["price", true],
    ["orderQuestion", true],
    ["labeling", true],
  ];
  return fields
    .filter(([, visible]) => visible)
    .map(([field]) => ({
      field,
      id: FIELD_IDS[field] ?? `product-${field}`,
      label: productFieldLabel(field, values),
    }));
}

// 返品の手数料の欄を出すか。返品を受ける、発送する商品のうち、送料が0円の注文がありうる商品だけ
// (送料無料の商品と、まとめて買うと送料無料になる数を入れた商品。FR-347)。
export function hasReturnFeeField(
  values: Pick<
    ProductInput,
    | "fulfillmentMethod"
    | "acceptsBuyerReturns"
    | "shippingFeeType"
    | "freeShippingMinQuantity"
  >,
): boolean {
  return (
    values.fulfillmentMethod === "shipping" &&
    values.acceptsBuyerReturns === "yes" &&
    (values.shippingFeeType === "free" ||
      ((values.shippingFeeType === "flat" ||
        values.shippingFeeType === "regional") &&
        values.freeShippingMinQuantity.trim() !== ""))
  );
}

const FIELD_IDS: Partial<Record<ProductField, string>> = {
  photoPaths: "product-photos",
  labeling: "product-labelingText",
};

export function productFieldLabel(
  field: ProductField,
  values: Pick<ProductInput, "fulfillmentMethod">,
): string {
  switch (field) {
    case "photoPaths":
      return "商品の写真";
    case "name":
      return "商品の名前";
    case "description":
      return "説明";
    case "price":
      return "価格(税込)";
    case "taxRate":
      return "消費税の税率";
    case "unitLabel":
      return "数え方";
    case "stock":
      return "在庫の数";
    case "fulfillmentMethod":
      return "受け渡しの方法";
    case "shippingFeeType":
      return "送料";
    case "flatShippingFee":
      return "送料の額(税込)";
    case "freeShippingMinQuantity":
      return "まとめて買うと送料無料になる数";
    case "regionalSize":
      return "荷物のサイズ";
    case "regionalCool":
      return "クール宅急便で送る";
    case "noHokkaidoOkinawa":
      return "北海道と沖縄には送らない";
    case "maxQuantity":
      return "1回の注文で買える数の上限";
    case "deliveryDays":
      return "発送までの日数";
    case "acceptsDeliveryDate":
      return "日時の指定";
    case "pickupPlace":
      return "受け取る場所";
    case "preparationDays":
      return values.fulfillmentMethod === "pickup"
        ? "受け取れる日"
        : "届く日を選べる日";
    case "sameDayOrderDeadline":
      return "当日受け取りの締め切り時刻";
    case "cancellationFeePercent":
      return "キャンセル料";
    case "acceptsBuyerReturns":
      return "お客さんの都合の返品";
    case "returnFee":
      return "返品の手数料";
    case "orderQuestion":
      return "注文のときの質問";
    case "orderAnswerRequired":
      return "この質問への答えを、必ず書いてもらう";
    case "labeling":
      return "商品の表示";
  }
}

// ほかの欄の値で、入れられる範囲が変わる欄。その欄を変えたときも、直したものとして扱う(値が正しいかは、送り直したときに確かめる)。
//   荷物のサイズ: クール宅急便は、120 サイズまで。
//   受け取れる日(届く日を選べる日): 店で受け取る商品は0日から、発送する商品は1日から。
//   送料無料になる数: 数量の上限まで。
//   返品の手数料: 価格まで。
const RANGE_DEPENDS_ON: Partial<Record<ProductField, ProductField>> = {
  regionalSize: "regionalCool",
  preparationDays: "fulfillmentMethod",
  freeShippingMinQuantity: "maxQuantity",
  returnFee: "price",
};

// 誤りになった欄のうち、まだ直していないものを、画面の並びの順に返す。
// 送った値と違う値にした欄と、選んだ内容によって画面から消えた欄は、除く。
export function remainingErrorFields(
  errorFields: readonly ProductField[],
  sent: ProductInput,
  current: ProductInput,
): VisibleField[] {
  return visibleProductFields(current).filter(({ field }) => {
    const dependsOn = RANGE_DEPENDS_ON[field];
    return (
      errorFields.includes(field) &&
      sameValue(sent[field], current[field]) &&
      (!dependsOn || sameValue(sent[dependsOn], current[dependsOn]))
    );
  });
}

// 送った値の改行は、ブラウザーが CRLF に変えているため、そろえてから比べる。
function sameValue(
  sent: ProductInput[ProductField],
  current: ProductInput[ProductField],
): boolean {
  if (typeof sent === "string" && typeof current === "string") {
    return normalizeNewlines(sent) === normalizeNewlines(current);
  }
  return JSON.stringify(sent) === JSON.stringify(current);
}

// 数の欄の値を、整数に直す。全角の数字とカンマを受け付ける(モジュールの確かめと同じ)。数でないときは null。
export function parseInteger(value: string): number | null {
  const normalized = value
    .trim()
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[,，]/g, "");
  return /^[0-9]+$/.test(normalized) ? Number(normalized) : null;
}
