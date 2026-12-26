import "server-only";

import {
  COOL_SIZE_MAX,
  DEFAULT_UNIT_LABEL,
  DELIVERY_DAYS_MAX,
  DESCRIPTION_MAX_LENGTH,
  DESCRIPTION_TEMPLATE,
  LABELING_MAX_LENGTH,
  NAME_MAX_LENGTH,
  ORDER_QUESTION_MAX_LENGTH,
  PHOTOS_MAX_COUNT,
  PICKUP_PLACE_MAX_LENGTH,
  PREPARATION_DAYS_MAX,
  type Product,
  type ProductInput,
  productPhotoUrl,
  REGIONAL_SIZES,
  UNIT_LABEL_MAX_LENGTH,
} from "@/modules/product";

import type { FormPhoto } from "./photo-field";
import type { ProductFormLimits } from "./product-form";

// 商品の登録と更新の画面(SCR-038)の、フォームに渡す値。範囲と長さは、モジュールから受け取る
// (モジュールは、サーバーだけが読み込むため)。

export const productFormLimits: ProductFormLimits = {
  nameMaxLength: NAME_MAX_LENGTH,
  descriptionMaxLength: DESCRIPTION_MAX_LENGTH,
  labelingMaxLength: LABELING_MAX_LENGTH,
  pickupPlaceMaxLength: PICKUP_PLACE_MAX_LENGTH,
  orderQuestionMaxLength: ORDER_QUESTION_MAX_LENGTH,
  unitLabelMaxLength: UNIT_LABEL_MAX_LENGTH,
  defaultUnitLabel: DEFAULT_UNIT_LABEL,
  regionalSizes: REGIONAL_SIZES,
  coolSizeMax: COOL_SIZE_MAX,
  preparationDaysMax: PREPARATION_DAYS_MAX,
  deliveryDaysMax: DELIVERY_DAYS_MAX,
  photosMaxCount: PHOTOS_MAX_COUNT,
};

// 新しい商品の最初の値。説明には、見出しのひな形を入れる(FR-321)。1回の注文で買える数の上限は、空にしておく(在庫の数まで買える)。
// 購入者の都合の返品は、「受けない」を選んでおく(森びとが何もしなくても、購入者の都合の返品を断れる。受ける森びとが、選び直す)。
export const newProductInput: ProductInput = {
  name: "",
  description: DESCRIPTION_TEMPLATE,
  price: "",
  stock: "",
  labeling: "",
  unitLabel: DEFAULT_UNIT_LABEL,
  taxRate: "",
  maxQuantity: "",
  fulfillmentMethod: "",
  shippingFeeType: "",
  flatShippingFee: "",
  freeShippingMinQuantity: "",
  regionalSize: "",
  regionalCool: "",
  noHokkaidoOkinawa: "",
  deliveryDays: "",
  acceptsDeliveryDate: "",
  preparationDays: "",
  sameDayOrderDeadline: "",
  pickupPlace: "",
  cancellationFeePercent: "",
  acceptsBuyerReturns: "no",
  returnFee: "",
  orderQuestion: "",
  orderAnswerRequired: "",
  photoPaths: [],
};

// 保存した商品を、フォームの値(文字)に直す。
export function productToInput(product: Product): ProductInput {
  return {
    name: product.name ?? "",
    description: product.description ?? "",
    price: numberText(product.price),
    stock: numberText(product.stock),
    labeling: product.labeling ?? "",
    unitLabel: product.unitLabel,
    taxRate: product.taxRate ?? "",
    maxQuantity: numberText(product.maxQuantity),
    fulfillmentMethod: product.fulfillmentMethod ?? "",
    shippingFeeType: product.shippingFeeType ?? "",
    flatShippingFee: numberText(product.flatShippingFee),
    freeShippingMinQuantity: numberText(product.freeShippingMinQuantity),
    regionalSize: numberText(product.regionalSize),
    regionalCool: product.regionalCool ? "on" : "",
    noHokkaidoOkinawa: product.noHokkaidoOkinawa ? "on" : "",
    deliveryDays: numberText(product.deliveryDays),
    acceptsDeliveryDate: product.acceptsDeliveryDate ? "on" : "",
    preparationDays: numberText(product.preparationDays),
    sameDayOrderDeadline: product.sameDayOrderDeadline ?? "",
    pickupPlace: product.pickupPlace ?? "",
    cancellationFeePercent: numberText(product.cancellationFeePercent),
    acceptsBuyerReturns:
      product.acceptsBuyerReturns === null
        ? ""
        : product.acceptsBuyerReturns
          ? "yes"
          : "no",
    returnFee: numberText(product.returnFee),
    orderQuestion: product.orderQuestion ?? "",
    orderAnswerRequired: product.orderAnswerRequired ? "on" : "",
    photoPaths: product.photoPaths,
  };
}

// 保存した商品の写真を、写真の欄に示す値に直す。
export function productToPhotos(product: Product): FormPhoto[] {
  return product.photoPaths.map((path) => ({
    path,
    url: productPhotoUrl(path),
  }));
}

function numberText(value: number | null): string {
  return value === null ? "" : String(value);
}
