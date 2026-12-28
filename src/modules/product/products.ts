import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";
import { normalizeNewlines } from "@/lib/newlines";
import { characterLength } from "@/lib/text-length";

// 商品(ENT-009。Issue #398)。森びと(生産者)が商品を登録し、下書きを公開し(出品。TRN-046)、販売を止め(FR-033)、コピーする。
// 読み書きは、その人のログインの状態で行う(AUTH-040)。データベースの行ごとの決まりは、森びとに自分の商品だけを通し、
// 書き込みの関数は、今のログインの状態が、役割が外れていない森びとのものであることを確かめ、その森びとの商品だけを書く(AUTH-039)。
// 入力の確かめは、ここと、データベースの表の決まり(check)の両方で行う(SYS-017)。範囲と長さは、2つで同じにする。
// 公開の条件(FR-036)は、データベースが公開の関数と表の決まりで確かめる。ここでは、足りない項目を画面に示すために、同じ条件を確かめる。

type Db = SupabaseClient<Database>;

export type ProductDeps = {
  createUserClient: (accessToken: string) => Db;
};

// 範囲と長さ。データベースの決まり(products の check)と同じにする。
// 写真の枚数(FR-328)。1枚の大きさと形式は、photos.ts にある。
export const PHOTOS_MAX_COUNT = 8;
export const NAME_MAX_LENGTH = 40;
export const DESCRIPTION_MAX_LENGTH = 3000;
export const LABELING_MAX_LENGTH = 3000;
export const PICKUP_PLACE_MAX_LENGTH = 200;
export const ORDER_QUESTION_MAX_LENGTH = 200;
// 数え方(個、パックなど。FR-322)。入れないときは「個」にする。
export const UNIT_LABEL_MAX_LENGTH = 10;
export const DEFAULT_UNIT_LABEL = "個";
// 販売を止めた商品に添える、森びとの一言(FR-326)。理由と次の予定の2文が入り、スマートフォンの幅で2行に収まる長さにする。
export const SALES_STOP_NOTE_MAX_LENGTH = 40;
// 価格の下限は、Stripe が日本円で受け付ける最小の額である。
export const PRICE_MIN = 50;
export const PRICE_MAX = 9_999_999;
export const STOCK_MAX = 99_999;
export const MAX_QUANTITY_MAX = 99;
// まとめて買うと送料無料になる数(FR-346)。1個の注文は「まとめて」でないため、2から。
export const FREE_SHIPPING_MIN_QUANTITY_MIN = 2;
export const FLAT_SHIPPING_FEE_MAX = 99_999;
// 引渡時期の上限は、注文から30日を超えて発送する商品は売れないため(FR-027、FR-280)。
export const DELIVERY_DAYS_MAX = 30;
// 準備の日数の上限。購入者が選べる日の終わりは、注文の日の28日後である(議事録_2026_1220)。
export const PREPARATION_DAYS_MAX = 27;
export const REGIONAL_SIZES = [60, 80, 100, 120, 140, 160, 180, 200] as const;
// 新しい商品の説明の欄に、初めから入れておく見出し(FR-321)。森びとが、何を書けばよいか迷わないようにするため。
// 要らない見出しは、森びとが消せる。
export const DESCRIPTION_TEMPLATE = [
  "▼ どんな商品か",
  "",
  "▼ 量、大きさ",
  "",
  "▼ こだわり",
  "",
  "▼ 注文の前に知ってほしいこと",
  "",
].join("\n");
// クール宅急便で選べるサイズの上限(FR-024)。
export const COOL_SIZE_MAX = 120;

export type TaxRate = "standard" | "reduced" | "exempt";
export type FulfillmentMethod = "shipping" | "pickup";
export type ShippingFeeType = "free" | "flat" | "regional";

// 商品の値。下書きでは、どの項目も空(null)でよい。
export type ProductValue = {
  name: string | null;
  description: string | null;
  // 消費税を含む総額(FR-021)。
  price: number | null;
  stock: number | null;
  // 商品の表示(食品や化粧品に必要な表示。FR-022)。
  labeling: string | null;
  unitLabel: string;
  taxRate: TaxRate | null;
  // 1回の注文で買える数量の上限(FR-025)。入れない商品は、在庫の数まで買える。
  maxQuantity: number | null;
  fulfillmentMethod: FulfillmentMethod | null;
  // 発送する商品だけ。
  shippingFeeType: ShippingFeeType | null;
  flatShippingFee: number | null;
  // まとめて買うと送料無料になる数(FR-346)。全国一律と地域別の商品だけ。使わない商品は null。
  freeShippingMinQuantity: number | null;
  regionalSize: number | null;
  regionalCool: boolean | null;
  noHokkaidoOkinawa: boolean;
  // 引渡時期(注文から何日以内に発送するか)。発送する商品だけ。
  deliveryDays: number | null;
  // 日時の指定を受けるか。店で受け取る商品は、必ず受ける。
  acceptsDeliveryDate: boolean;
  // 準備の日数(購入者が選べる日は、注文の日の、この日数のあとから)。日時の指定を受ける商品だけ。
  preparationDays: number | null;
  // 当日の受け取りを、何時までの注文で受けるか("HH:MM"。日本時間)。準備の日数が0日の商品だけ。
  sameDayOrderDeadline: string | null;
  // 店で受け取る商品だけ。
  pickupPlace: string | null;
  cancellationFeePercent: number | null;
  acceptsBuyerReturns: boolean | null;
  // 返品の手数料(円。FR-347)。購入者の都合の返品で、送料が0円だった注文の返金の額から引く。
  // 返品を受ける、発送する商品のうち、送料無料の商品と、送料無料になる数を入れた商品だけ。引かない商品は null。
  returnFee: number | null;
  orderQuestion: string | null;
  orderAnswerRequired: boolean;
  // 写真の場所。並び順のまま持ち、1枚目を一覧に示す(FR-328)。
  photoPaths: string[];
};

// 商品の状態。下書き、公開、非公開(FR-324。値は archived)。森びとが非公開にした商品は、お客さんに見えず、注文できない。
export type ProductStatus = "draft" | "published" | "archived";

export type Product = ProductValue & {
  productId: string;
  status: ProductStatus;
  salesStopped: boolean;
  // 販売を止めた商品に添える、森びとの一言(FR-326)。ないときは null。購入者に見せるのは、販売を止めている間だけである。
  salesStopNote: string | null;
  licenseConfirmedAt: string | null;
  publishedAt: string | null;
  updatedAt: string;
  // 管理者が公開停止にした日時(FR-177)。公開停止にしていないときは null。公開停止の間は、お客さんに見えず、注文できない。
  hiddenAt: string | null;
  // 版の番号。直すときに保存の関数へ渡し、画面を開いたあとに変わっていないかを確かめる(楽観的ロック)。
  version: number;
};

// 画面の入力。どの項目も、フォームの文字のまま受け取る。チェックボックスは、チェックがあると "on" になる。
export type ProductInput = {
  name: string;
  description: string;
  price: string;
  stock: string;
  labeling: string;
  unitLabel: string;
  taxRate: string;
  maxQuantity: string;
  fulfillmentMethod: string;
  shippingFeeType: string;
  flatShippingFee: string;
  freeShippingMinQuantity: string;
  regionalSize: string;
  regionalCool: string;
  noHokkaidoOkinawa: string;
  deliveryDays: string;
  acceptsDeliveryDate: string;
  preparationDays: string;
  sameDayOrderDeadline: string;
  pickupPlace: string;
  cancellationFeePercent: string;
  acceptsBuyerReturns: string;
  returnFee: string;
  orderQuestion: string;
  orderAnswerRequired: string;
  // 送り終えた写真の場所。並び順のまま受け取る。
  photoPaths: string[];
};

export type ProductField = keyof ProductInput;

export type ProductInputError =
  | "required"
  | "too_long"
  | "number_invalid"
  | "out_of_range"
  | "choice_invalid"
  | "time_invalid"
  | "cool_size_too_large"
  // 送料無料になる数が、数量の上限より大きい(その数を買えない)。
  | "above_max_quantity"
  // 返品の手数料が、価格より大きい。
  | "above_price";

export type ProductValidation =
  | { ok: true; value: ProductValue }
  | { ok: false; errors: Partial<Record<ProductField, ProductInputError>> };

// 下書きの入力を確かめ、保存する形に直す。空の項目は、空のまま保存する(下書きは、必須の項目が空でも保存できる)。
// 入れた項目は、範囲と長さを確かめる。選んだ受け渡しの方法と送料の決め方に合わない項目は、画面で隠れていても捨てる
// (データベースの決まりが、合わない値を持たせないため。ENT-009)。店で受け取る商品は、日時の指定を必ず受ける。
export function validateProductInput(input: ProductInput): ProductValidation {
  const errors: Partial<Record<ProductField, ProductInputError>> = {};

  const fulfillmentMethod = choice(
    input.fulfillmentMethod,
    ["shipping", "pickup"] as const,
    "fulfillmentMethod",
    errors,
  );
  const isPickup = fulfillmentMethod === "pickup";
  const shippingFeeType = isPickup
    ? null
    : choice(
        input.shippingFeeType,
        ["free", "flat", "regional"] as const,
        "shippingFeeType",
        errors,
      );
  const acceptsDeliveryDate = isPickup || checked(input.acceptsDeliveryDate);

  const regionalSize =
    shippingFeeType === "regional"
      ? integer(input.regionalSize, 60, 200, "regionalSize", errors)
      : null;
  if (
    regionalSize !== null &&
    !(REGIONAL_SIZES as readonly number[]).includes(regionalSize)
  ) {
    errors.regionalSize = "choice_invalid";
  }
  const regionalCool =
    shippingFeeType === "regional" ? checked(input.regionalCool) : null;
  if (regionalCool && regionalSize !== null && regionalSize > COOL_SIZE_MAX) {
    errors.regionalSize = "cool_size_too_large";
  }

  const preparationDays = acceptsDeliveryDate
    ? integer(
        input.preparationDays,
        isPickup ? 0 : 1,
        PREPARATION_DAYS_MAX,
        "preparationDays",
        errors,
      )
    : null;
  const sameDayOrderDeadline =
    preparationDays === 0 ? time(input.sameDayOrderDeadline, errors) : null;

  const maxQuantity = integer(
    input.maxQuantity,
    1,
    MAX_QUANTITY_MAX,
    "maxQuantity",
    errors,
  );
  // 送料無料になる数は、送料がかかる商品(全国一律、地域別)だけが持つ(FR-346)。
  const freeShippingMinQuantity =
    shippingFeeType === "flat" || shippingFeeType === "regional"
      ? integer(
          input.freeShippingMinQuantity,
          FREE_SHIPPING_MIN_QUANTITY_MIN,
          MAX_QUANTITY_MAX,
          "freeShippingMinQuantity",
          errors,
        )
      : null;
  if (
    freeShippingMinQuantity !== null &&
    maxQuantity !== null &&
    freeShippingMinQuantity > maxQuantity
  ) {
    errors.freeShippingMinQuantity = "above_max_quantity";
  }

  const orderQuestion = text(
    input.orderQuestion,
    ORDER_QUESTION_MAX_LENGTH,
    "orderQuestion",
    errors,
  );

  const price = integer(input.price, PRICE_MIN, PRICE_MAX, "price", errors);
  const acceptsBuyerReturns = yesNo(
    input.acceptsBuyerReturns,
    "acceptsBuyerReturns",
    errors,
  );
  // 返品の手数料は、返品を受ける、発送する商品のうち、送料が0円の注文がありうる商品だけが持つ(FR-347)。
  const returnFee =
    fulfillmentMethod === "shipping" &&
    acceptsBuyerReturns === true &&
    (shippingFeeType === "free" || freeShippingMinQuantity !== null)
      ? integer(input.returnFee, 0, PRICE_MAX, "returnFee", errors)
      : null;
  if (returnFee !== null && price !== null && returnFee > price) {
    errors.returnFee = "above_price";
  }

  const value: ProductValue = {
    name: text(input.name, NAME_MAX_LENGTH, "name", errors),
    description: text(
      input.description,
      DESCRIPTION_MAX_LENGTH,
      "description",
      errors,
    ),
    price,
    stock: integer(input.stock, 0, STOCK_MAX, "stock", errors),
    labeling: text(input.labeling, LABELING_MAX_LENGTH, "labeling", errors),
    // 数え方は、空にできない(データベースの列が空を持たない)。入れないときは「個」にする。
    unitLabel:
      text(input.unitLabel, UNIT_LABEL_MAX_LENGTH, "unitLabel", errors) ??
      DEFAULT_UNIT_LABEL,
    taxRate: choice(
      input.taxRate,
      ["standard", "reduced", "exempt"] as const,
      "taxRate",
      errors,
    ),
    maxQuantity,
    fulfillmentMethod,
    shippingFeeType,
    flatShippingFee:
      shippingFeeType === "flat"
        ? integer(
            input.flatShippingFee,
            1,
            FLAT_SHIPPING_FEE_MAX,
            "flatShippingFee",
            errors,
          )
        : null,
    freeShippingMinQuantity,
    regionalSize,
    regionalCool,
    // 「北海道と沖縄には送らない」は、送料無料と全国一律の商品だけ(FR-284)。
    noHokkaidoOkinawa:
      (shippingFeeType === "free" || shippingFeeType === "flat") &&
      checked(input.noHokkaidoOkinawa),
    deliveryDays: isPickup
      ? null
      : integer(
          input.deliveryDays,
          1,
          DELIVERY_DAYS_MAX,
          "deliveryDays",
          errors,
        ),
    acceptsDeliveryDate,
    preparationDays,
    sameDayOrderDeadline,
    pickupPlace: isPickup
      ? text(input.pickupPlace, PICKUP_PLACE_MAX_LENGTH, "pickupPlace", errors)
      : null,
    cancellationFeePercent: isPickup
      ? integer(
          input.cancellationFeePercent,
          0,
          100,
          "cancellationFeePercent",
          errors,
        )
      : null,
    acceptsBuyerReturns,
    returnFee,
    orderQuestion,
    // 答えを必須にできるのは、質問があるときだけ。
    orderAnswerRequired:
      orderQuestion !== null && checked(input.orderAnswerRequired),
    photoPaths: photoPaths(input.photoPaths, errors),
  };

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }
  return { ok: true, value };
}

// 公開するのに足りない商品の項目を返す(FR-036、TRN-046)。データベースの決まり(products_published_check)と同じ条件である。
// 森びとの項目(特定商取引法に基づく表記、発送元の都道府県)と、販売に必要な許可の確認は、公開の関数が確かめる。
export function missingForPublish(value: ProductValue): ProductField[] {
  const missing: ProductField[] = [];
  const need = (field: ProductField, filled: boolean) => {
    if (!filled) {
      missing.push(field);
    }
  };
  need("photoPaths", value.photoPaths.length > 0);
  need("name", value.name !== null);
  need("description", value.description !== null);
  need("price", value.price !== null);
  need("stock", value.stock !== null);
  need("taxRate", value.taxRate !== null);
  need("fulfillmentMethod", value.fulfillmentMethod !== null);
  if (value.fulfillmentMethod === "shipping") {
    need("shippingFeeType", value.shippingFeeType !== null);
    if (value.shippingFeeType === "flat") {
      need("flatShippingFee", value.flatShippingFee !== null);
    }
    if (value.shippingFeeType === "regional") {
      need("regionalSize", value.regionalSize !== null);
    }
    need("deliveryDays", value.deliveryDays !== null);
  }
  if (value.fulfillmentMethod === "pickup") {
    need("pickupPlace", value.pickupPlace !== null);
    need("cancellationFeePercent", value.cancellationFeePercent !== null);
  }
  if (value.acceptsDeliveryDate) {
    need("preparationDays", value.preparationDays !== null);
  }
  if (value.preparationDays === 0) {
    need("sameDayOrderDeadline", value.sameDayOrderDeadline !== null);
  }
  need("acceptsBuyerReturns", value.acceptsBuyerReturns !== null);
  return missing;
}

// 保存とコピーの結果。データベースの関数の返す値と同じである。
//   saved: 保存した(productId は、その商品の id。version は、保存したあとの版の番号)。
//   invalid: データベースの決まりに合わなかった(公開した商品で、公開の条件を外す入力を含む)。
//   conflict: 画面を開いたあとに、商品が変わった(注文で在庫が減った、ほかのタブで直したなど)。開き直してもらう。
//   fulfillment_locked: 公開した商品の受け渡しの方法を変えようとした。変えるときは、コピーして別の商品にする。
//   photo_missing: 新しく足した写真が、ファイルの保存にない(送ってから時間がたったときなど)。選び直してもらう。
//   not_found: 自分の商品にない。
//   not_producer: ログインを終えた、役割が外れていない森びとでない。
export type SaveProductResult =
  | { status: "saved"; productId: string; version: number }
  | {
      status:
        | "invalid"
        | "conflict"
        | "fulfillment_locked"
        | "photo_missing"
        | "not_found"
        | "not_producer";
    };

// 直す商品と、画面を開いたときの版の番号。新しい下書きを作るときは null にする。
export type SaveProductTarget = { productId: string; version: number } | null;

export async function saveProduct(
  deps: ProductDeps,
  accessToken: string,
  target: SaveProductTarget,
  value: ProductValue,
): Promise<SaveProductResult> {
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("product_save", {
      p_no_hokkaido_okinawa: value.noHokkaidoOkinawa,
      p_accepts_delivery_date: value.acceptsDeliveryDate,
      p_order_answer_required: value.orderAnswerRequired,
      p_photo_paths: value.photoPaths,
      // 空の値は渡さず、データベースで空にする。
      ...present({
        p_product_id: target?.productId ?? null,
        p_expected_version: target?.version ?? null,
        p_name: value.name,
        p_description: value.description,
        p_price: value.price,
        p_stock: value.stock,
        p_labeling: value.labeling,
        p_tax_rate: value.taxRate,
        p_max_quantity: value.maxQuantity,
        p_fulfillment_method: value.fulfillmentMethod,
        p_shipping_fee_type: value.shippingFeeType,
        p_flat_shipping_fee: value.flatShippingFee,
        p_free_shipping_min_quantity: value.freeShippingMinQuantity,
        p_regional_size: value.regionalSize,
        p_regional_cool: value.regionalCool,
        p_delivery_days: value.deliveryDays,
        p_preparation_days: value.preparationDays,
        p_same_day_order_deadline: value.sameDayOrderDeadline,
        p_pickup_place: value.pickupPlace,
        p_cancellation_fee_percent: value.cancellationFeePercent,
        p_accepts_buyer_returns: value.acceptsBuyerReturns,
        p_return_fee: value.returnFee,
        p_order_question: value.orderQuestion,
        p_unit_label: value.unitLabel,
      }),
    });
  if (error) {
    throw error;
  }
  return toSaveProductResult(data);
}

// 商品をコピーして、同じ内容の下書きを作る。販売に必要な許可を確かめた日時は、引き継がない(議事録_2026_1220)。
export async function copyProduct(
  deps: ProductDeps,
  accessToken: string,
  productId: string,
): Promise<SaveProductResult> {
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("product_copy", { p_product_id: productId });
  if (error) {
    throw error;
  }
  return toSaveProductResult(data);
}

function toSaveProductResult(data: {
  status: string | null;
  product_id: string | null;
  version: number | null;
}): SaveProductResult {
  if (
    data.status === "saved" &&
    data.product_id !== null &&
    data.version !== null
  ) {
    return {
      status: "saved",
      productId: data.product_id,
      version: data.version,
    };
  }
  if (
    data.status === "invalid" ||
    data.status === "conflict" ||
    data.status === "fulfillment_locked" ||
    data.status === "photo_missing" ||
    data.status === "not_found" ||
    data.status === "not_producer"
  ) {
    return { status: data.status };
  }
  throw new Error(`商品の保存の結果が正しくありません: ${data.status}`);
}

// 公開の結果。データベースの関数の返す値と同じである。確かめる順(画面に示す順)は、公開の関数の注記にある。
export const PUBLISH_RESULTS = [
  "published",
  "not_draft",
  "cannot_publish",
  "license_not_confirmed",
  "legal_notice_missing",
  "shipping_origin_missing",
  "incomplete",
  "not_found",
  "not_producer",
] as const;
export type PublishProductResult = (typeof PUBLISH_RESULTS)[number];

// 下書きを公開する(出品。FR-036、TRN-046)。licenseConfirmed は、販売に必要な許可を確かめたというチェックである。
export async function publishProduct(
  deps: ProductDeps,
  accessToken: string,
  productId: string,
  licenseConfirmed: boolean,
): Promise<PublishProductResult> {
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("product_publish", {
      p_product_id: productId,
      p_license_confirmed: licenseConfirmed,
    });
  if (error) {
    throw error;
  }
  if ((PUBLISH_RESULTS as readonly string[]).includes(data)) {
    return data as PublishProductResult;
  }
  throw new Error(`商品の公開の結果が正しくありません: ${data}`);
}

// invalid: 一言が決まり(SALES_STOP_NOTE_MAX_LENGTH、1行)に合わない。販売の停止も、一言も、変えていない。
export type SetSalesStoppedResult =
  "saved" | "not_published" | "invalid" | "not_found" | "not_producer";

// 販売を止める、または再開する(FR-033)。公開した商品だけ。
// 止めるときは、一言(FR-326)も書く。note が null のときは、一言をなくす。
// 再開するときは、一言を変えない(次に止めるときに使う)。一言は、readSalesStopNote で確かめてから渡す。
// 止めている商品の一言だけを直すときは、setProductSalesStopNote を使う(販売中の商品を止めないため)。
export async function setProductSalesStopped(
  deps: ProductDeps,
  accessToken: string,
  productId: string,
  stopped: boolean,
  note: string | null = null,
): Promise<SetSalesStoppedResult> {
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("product_set_sales_stopped", {
      p_product_id: productId,
      p_stopped: stopped,
      // 渡さない引数は、データベースの関数で空(null)になる。
      ...(stopped && note !== null ? { p_note: note } : {}),
    });
  if (error) {
    throw error;
  }
  if (
    data === "saved" ||
    data === "not_published" ||
    data === "invalid" ||
    data === "not_found" ||
    data === "not_producer"
  ) {
    return data;
  }
  throw new Error(`販売の停止の結果が正しくありません: ${data}`);
}

// 販売を止めている商品の、一言だけを直す(FR-326)。販売の停止と再開は変えない。note が null のときは、一言をなくす。
//   not_stopped: 販売中の商品(一言の欄を開いたあとに、別の画面で再開したときなど)。一言も販売も変えていない。
export type SetSalesStopNoteResult =
  | "saved"
  | "not_stopped"
  | "not_published"
  | "invalid"
  | "not_found"
  | "not_producer";

const SET_SALES_STOP_NOTE_RESULTS: readonly string[] = [
  "saved",
  "not_stopped",
  "not_published",
  "invalid",
  "not_found",
  "not_producer",
];

export async function setProductSalesStopNote(
  deps: ProductDeps,
  accessToken: string,
  productId: string,
  note: string | null,
): Promise<SetSalesStopNoteResult> {
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("product_set_sales_stop_note", {
      p_product_id: productId,
      // 渡さない引数は、データベースの関数で空(null)になる。
      ...(note !== null ? { p_note: note } : {}),
    });
  if (error) {
    throw error;
  }
  if (SET_SALES_STOP_NOTE_RESULTS.includes(data)) {
    return data as SetSalesStopNoteResult;
  }
  throw new Error(`一言の保存の結果が正しくありません: ${data}`);
}

// 画面から受け取った一言(FR-326)を確かめる。前後の空白を除き、空なら一言なし(null)にする。
// 長すぎるもの(too_long)と、改行のあるもの(multiline)は断る。データベースの決まり(products_sales_stop_note_check)と同じにする。
export type SalesStopNoteReading =
  | { ok: true; note: string | null }
  | { ok: false; error: "too_long" | "multiline" };

export function readSalesStopNote(raw: string): SalesStopNoteReading {
  const note = raw.trim();
  if (note === "") {
    return { ok: true, note: null };
  }
  if (/[\r\n]/.test(note)) {
    return { ok: false, error: "multiline" };
  }
  if (characterLength(note) > SALES_STOP_NOTE_MAX_LENGTH) {
    return { ok: false, error: "too_long" };
  }
  return { ok: true, note };
}

const PRODUCT_COLUMNS =
  "id, status, name, description, price, stock, labeling, unit_label, tax_rate, max_quantity, fulfillment_method, shipping_fee_type, flat_shipping_fee, free_shipping_min_quantity, regional_size, regional_cool, no_hokkaido_okinawa, delivery_days, accepts_delivery_date, preparation_days, same_day_order_deadline, pickup_place, cancellation_fee_percent, accepts_buyer_returns, return_fee, order_question, order_answer_required, photo_paths, sales_stopped, sales_stop_note, license_confirmed_at, published_at, updated_at, hidden_at, version";

type ProductRow = Pick<
  Database["public"]["Tables"]["products"]["Row"],
  | "id"
  | "status"
  | "name"
  | "description"
  | "price"
  | "stock"
  | "labeling"
  | "unit_label"
  | "tax_rate"
  | "max_quantity"
  | "fulfillment_method"
  | "shipping_fee_type"
  | "flat_shipping_fee"
  | "free_shipping_min_quantity"
  | "regional_size"
  | "regional_cool"
  | "no_hokkaido_okinawa"
  | "delivery_days"
  | "accepts_delivery_date"
  | "preparation_days"
  | "same_day_order_deadline"
  | "pickup_place"
  | "cancellation_fee_percent"
  | "accepts_buyer_returns"
  | "return_fee"
  | "order_question"
  | "order_answer_required"
  | "photo_paths"
  | "sales_stopped"
  | "sales_stop_note"
  | "license_confirmed_at"
  | "published_at"
  | "updated_at"
  | "hidden_at"
  | "version"
>;

// 公開した商品を非公開にする(FR-324)。販売を止めたかどうかと、お客さんへの一言は変えない。
// 状態の値と関数の名前は、前の呼び方(保管。archived)のままである。結果は、データベースの関数の返す値と同じである。
//   archived: 非公開にした。not_published: 公開した商品でない(下書きと、非公開の商品)。
export type ArchiveProductResult =
  "archived" | "not_published" | "not_found" | "not_producer";

export async function archiveProduct(
  deps: ProductDeps,
  accessToken: string,
  productId: string,
): Promise<ArchiveProductResult> {
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("product_archive", { p_product_id: productId });
  if (error) {
    throw error;
  }
  if (
    data === "archived" ||
    data === "not_published" ||
    data === "not_found" ||
    data === "not_producer"
  ) {
    return data;
  }
  throw new Error(`商品を非公開にした結果が正しくありません: ${data}`);
}

// 非公開の商品を、公開に戻す(FR-324)。非公開にする前の状態(販売中か販売停止中)に、そのまま戻る。
//   restored: 公開に戻した。not_archived: 非公開の商品でない。
export type UnarchiveProductResult =
  "restored" | "not_archived" | "not_found" | "not_producer";

export async function unarchiveProduct(
  deps: ProductDeps,
  accessToken: string,
  productId: string,
): Promise<UnarchiveProductResult> {
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("product_unarchive", { p_product_id: productId });
  if (error) {
    throw error;
  }
  if (
    data === "restored" ||
    data === "not_archived" ||
    data === "not_found" ||
    data === "not_producer"
  ) {
    return data;
  }
  throw new Error(`商品を公開に戻した結果が正しくありません: ${data}`);
}

// 下書きを削除する(FR-323)。公開した商品と非公開の商品は削除しない(注文と通知の記録につながるため)。
//   deleted: 削除した。not_draft: 下書きでない。
export type DeleteDraftResult =
  "deleted" | "not_draft" | "not_found" | "not_producer";

export async function deleteDraftProduct(
  deps: ProductDeps,
  accessToken: string,
  productId: string,
): Promise<DeleteDraftResult> {
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("product_delete_draft", { p_product_id: productId });
  if (error) {
    throw error;
  }
  if (
    data === "deleted" ||
    data === "not_draft" ||
    data === "not_found" ||
    data === "not_producer"
  ) {
    return data;
  }
  throw new Error(`下書きの削除の結果が正しくありません: ${data}`);
}

// 商品の一覧(SCR-037)の1ページの件数。
export const OWN_PRODUCTS_PAGE_SIZE = 10;

// 商品の一覧(SCR-037)のカードに示す項目。一覧では、説明などの長い項目を読まない。
export type ProductSummary = Pick<
  Product,
  | "productId"
  | "status"
  | "name"
  | "price"
  | "stock"
  | "unitLabel"
  | "salesStopped"
  | "salesStopNote"
  | "updatedAt"
  | "hiddenAt"
> & {
  // 1枚目の写真の場所。写真のない下書きでは null。
  photoPath: string | null;
};

// 商品の一覧のタブ(FR-325)。published は公開中、private は非公開(森びとが自分で下げた商品)、draft は下書き。
// 管理者が公開停止にしている商品(FR-177)は、どのタブにも入れず、hidden で返す。
export type OwnProductsView = "published" | "private" | "draft";

export const OWN_PRODUCTS_VIEWS = [
  "published",
  "private",
  "draft",
] as const satisfies readonly OwnProductsView[];

// タブと、商品の状態の値。非公開の状態の値は、前の呼び方(保管。archived)のままである。
const VIEW_STATUS: Record<OwnProductsView, ProductStatus> = {
  published: "published",
  private: "archived",
  draft: "draft",
};

// 公開停止の商品を、一覧の上に並べる数の上限。公開停止は、まれな措置のため、ページ送りを付けない。
export const OWN_HIDDEN_PRODUCTS_MAX = 50;

export type OwnProductsPage = {
  products: ProductSummary[];
  // 森びとの商品の数。タブごとに数える(タブの件数と、ページ送りに示す)。公開停止の商品は、数えない。
  counts: Record<OwnProductsView, number>;
  // 管理者が公開停止にしている商品。どのタブでも、一覧の上に示す。
  hidden: ProductSummary[];
};

const PRODUCT_SUMMARY_COLUMNS =
  "id, status, name, price, stock, unit_label, sales_stopped, sales_stop_note, updated_at, hidden_at, photo_paths";

// 商品を読む森びと。その人のログインの状態(accessToken)で読み、その森びとの商品(producerId)に絞る。
// 行ごとの決まりも自分の商品だけを通すが、購入者に見せる読み取りの決まり(公開した商品はだれでも読める)を足すと、
// 決まりは「どれかを満たせば読める」でまとまるため、ほかの森びとの公開した商品まで返るようになる。そのため、読み取りでも絞る。
export type ProductOwner = { accessToken: string; producerId: string };

// 森びとの商品のうち、1ページ分を、新しく登録したものから並べて読む(商品の一覧。SCR-037)。
// 読むのは、そのページの行だけにする(商品が増えても、読み込みと表示が遅くならないようにするため)。page は 1 から数える。
// 並びは、登録した順にする。直した順にすると、販売を止めたり直したりするたびに、その商品が一覧の先頭に移り、
// 森びとが、操作した商品と、続けて操作するつもりだった商品を見失うためである。
// 商品の数より後ろのページは、商品を返さず、商品の数だけを返す(画面が、最後のページを開き直す)。
// view は、タブ(公開中、非公開、下書き)である。管理者が公開停止にしている商品は、タブに入れず、hidden で返す。
export async function listOwnProducts(
  deps: ProductDeps,
  owner: ProductOwner,
  page: number,
  view: OwnProductsView,
): Promise<OwnProductsPage> {
  if (!Number.isSafeInteger(page) || page < 1) {
    throw new Error(`ページの番号が正しくありません: ${page}`);
  }
  if (!UUID_PATTERN.test(owner.producerId)) {
    throw new Error(`森びとの id が正しくありません: ${owner.producerId}`);
  }
  const db = deps.createUserClient(owner.accessToken);
  const countOf = (target: OwnProductsView) =>
    db
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("producer_id", owner.producerId)
      .eq("status", VIEW_STATUS[target])
      .is("hidden_at", null);
  const [otherA, otherB] = OWN_PRODUCTS_VIEWS.filter((item) => item !== view);
  const from = (page - 1) * OWN_PRODUCTS_PAGE_SIZE;
  const [listed, countA, countB, hiddenRows] = await Promise.all([
    db
      .from("products")
      .select(PRODUCT_SUMMARY_COLUMNS, { count: "exact" })
      .eq("producer_id", owner.producerId)
      .eq("status", VIEW_STATUS[view])
      .is("hidden_at", null)
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, from + OWN_PRODUCTS_PAGE_SIZE - 1),
    countOf(otherA),
    countOf(otherB),
    db
      .from("products")
      .select(PRODUCT_SUMMARY_COLUMNS)
      .eq("producer_id", owner.producerId)
      .not("hidden_at", "is", null)
      .order("hidden_at", { ascending: false })
      .order("id")
      .limit(OWN_HIDDEN_PRODUCTS_MAX),
  ]);
  if (countA.error) {
    throw countA.error;
  }
  if (countB.error) {
    throw countB.error;
  }
  if (hiddenRows.error) {
    throw hiddenRows.error;
  }
  const others = {
    [otherA]: requireCount(countA.count),
    [otherB]: requireCount(countB.count),
  };
  const hidden = hiddenRows.data.map(toProductSummary);
  const { data, error, count } = listed;
  if (error?.code === RANGE_NOT_SATISFIABLE) {
    // 範囲の始まりが、商品の数を超えている(データの口が断る)。商品の数だけを数え直す。
    const counted = await countOf(view);
    if (counted.error) {
      throw counted.error;
    }
    return {
      products: [],
      counts: { ...others, [view]: requireCount(counted.count) } as Record<
        OwnProductsView,
        number
      >,
      hidden,
    };
  }
  if (error) {
    throw error;
  }
  return {
    products: data.map(toProductSummary),
    counts: { ...others, [view]: requireCount(count) } as Record<
      OwnProductsView,
      number
    >,
    hidden,
  };
}

function toProductSummary(row: {
  id: string;
  status: string;
  name: string | null;
  price: number | null;
  stock: number | null;
  unit_label: string;
  sales_stopped: boolean;
  sales_stop_note: string | null;
  updated_at: string;
  hidden_at: string | null;
  photo_paths: string[];
}): ProductSummary {
  return {
    productId: row.id,
    status: toProductStatus(row.status),
    name: row.name,
    price: row.price,
    stock: row.stock,
    unitLabel: row.unit_label,
    salesStopped: row.sales_stopped,
    salesStopNote: row.sales_stop_note,
    updatedAt: row.updated_at,
    hiddenAt: row.hidden_at,
    photoPath: row.photo_paths[0] ?? null,
  };
}

function toProductStatus(status: string): ProductStatus {
  if (status === "draft" || status === "published" || status === "archived") {
    return status;
  }
  throw new Error(`商品の状態が正しくありません: ${status}`);
}

// データの口が、求めた範囲に行がないときに返す誤りのコード(PostgREST の「Requested range not satisfiable」)。
const RANGE_NOT_SATISFIABLE = "PGRST103";

function requireCount(count: number | null): number {
  if (count === null) {
    throw new Error("商品の数を読めませんでした");
  }
  return count;
}

// 商品の一覧(SCR-037)の札。森びとが、商品が今どうなっているかを一目で分かるようにする。
// 販売を止めていて在庫も0の商品は「販売停止中」にする(商品ページの表示と同じ順。FR-034)。
// Stripe の支払いの受け付けが止まっていることは、商品ごとの札ではなく、一覧の上の案内で示す。札を「販売停止中」にすると、
// 「販売を再開する」を押しても売れるようにならず、森びとが、何が止めているのかを分からなくなるため(議事録_2026_1221)。
// 森びとが非公開にした商品(状態の値は archived)は、「非公開」と示す(お客さんに見えないことが分かるようにする)。
// 管理者が公開停止にした商品(FR-177)は、「公開停止」と示す。販売中や販売停止中と示すと、お客さんに見えていると受け取られるためである。
// 森びとが非公開にしたあとに公開停止になった商品も、「公開停止」と示す(森びとが自分では戻せないことが分かるようにする)。
export type ProductListStatus =
  "draft" | "archived" | "hidden" | "stopped" | "soldOut" | "selling";

export function productListStatus(
  product: Pick<ProductSummary, "status" | "salesStopped" | "stock"> & {
    hiddenAt?: string | null;
  },
): ProductListStatus {
  if (product.status === "draft") {
    return "draft";
  }
  if (product.hiddenAt) {
    return "hidden";
  }
  if (product.status === "archived") {
    return "archived";
  }
  if (product.salesStopped) {
    return "stopped";
  }
  if (product.stock === 0) {
    return "soldOut";
  }
  return "selling";
}

// 森びとの商品を1つ読む(商品の登録と更新。SCR-038)。自分の商品にないときは null を返す。
// 商品の id の形でない値は、データベースに渡さずに null を返す(データベースが形の誤りを返すため)。
export async function getOwnProduct(
  deps: ProductDeps,
  owner: ProductOwner,
  productId: string,
): Promise<Product | null> {
  if (!UUID_PATTERN.test(productId)) {
    return null;
  }
  if (!UUID_PATTERN.test(owner.producerId)) {
    throw new Error(`森びとの id が正しくありません: ${owner.producerId}`);
  }
  const { data, error } = await deps
    .createUserClient(owner.accessToken)
    .from("products")
    .select(PRODUCT_COLUMNS)
    .eq("id", productId)
    .eq("producer_id", owner.producerId)
    .maybeSingle();
  if (error) {
    throw error;
  }
  return data === null ? null : toProduct(data);
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toProduct(row: ProductRow): Product {
  return {
    productId: row.id,
    status: toProductStatus(row.status),
    name: row.name,
    description: row.description,
    price: row.price,
    stock: row.stock,
    labeling: row.labeling,
    unitLabel: row.unit_label,
    taxRate: row.tax_rate as TaxRate | null,
    maxQuantity: row.max_quantity,
    fulfillmentMethod: row.fulfillment_method as FulfillmentMethod | null,
    shippingFeeType: row.shipping_fee_type as ShippingFeeType | null,
    flatShippingFee: row.flat_shipping_fee,
    freeShippingMinQuantity: row.free_shipping_min_quantity,
    regionalSize: row.regional_size,
    regionalCool: row.regional_cool,
    noHokkaidoOkinawa: row.no_hokkaido_okinawa,
    deliveryDays: row.delivery_days,
    acceptsDeliveryDate: row.accepts_delivery_date,
    preparationDays: row.preparation_days,
    // データベースの時刻は "HH:MM:SS" のため、画面の形 "HH:MM" に直す。
    sameDayOrderDeadline:
      row.same_day_order_deadline === null
        ? null
        : row.same_day_order_deadline.slice(0, 5),
    pickupPlace: row.pickup_place,
    cancellationFeePercent: row.cancellation_fee_percent,
    acceptsBuyerReturns: row.accepts_buyer_returns,
    returnFee: row.return_fee,
    orderQuestion: row.order_question,
    orderAnswerRequired: row.order_answer_required,
    photoPaths: row.photo_paths,
    salesStopped: row.sales_stopped,
    salesStopNote: row.sales_stop_note,
    licenseConfirmedAt: row.license_confirmed_at,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
    hiddenAt: row.hidden_at,
    version: row.version,
  };
}

// 空の値の項目を外す。データベースの関数は、渡さない引数を空にする。
function present<T extends Record<string, unknown>>(
  values: T,
): { [K in keyof T]?: NonNullable<T[K]> } {
  return Object.fromEntries(
    Object.entries(values).filter(([, v]) => v !== null),
  ) as { [K in keyof T]?: NonNullable<T[K]> };
}

// 文の項目。前後の空白と改行を外し、空なら null にする(データベースの決まりの btrim は空白だけを外すため、改行も外して合わせる)。
function text(
  value: string,
  maxLength: number,
  field: ProductField,
  errors: Partial<Record<ProductField, ProductInputError>>,
): string | null {
  // 改行は LF にそろえ、画面の文字数と同じく、1文字と数える。
  const trimmed = normalizeNewlines(value).replace(/^\s+|\s+$/g, "");
  if (trimmed === "") {
    return null;
  }
  if (characterLength(trimmed) > maxLength) {
    errors[field] = "too_long";
  }
  return trimmed;
}

// 写真の場所(FR-328)。形と、枚数と、重なりを確かめる。その森びとの写真だけであることと、ファイルがあることは、データベースが確かめる。
function photoPaths(
  paths: string[],
  errors: Partial<Record<ProductField, ProductInputError>>,
): string[] {
  if (paths.length > PHOTOS_MAX_COUNT) {
    errors.photoPaths = "out_of_range";
  } else if (
    new Set(paths).size !== paths.length ||
    !paths.every((path) => PHOTO_PATH_PATTERN.test(path))
  ) {
    errors.photoPaths = "choice_invalid";
  }
  return paths;
}

const PHOTO_PATH_PATTERN = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/;

// 整数の項目。全角の数字とカンマを受け付ける。空なら null にする。
function integer(
  value: string,
  min: number,
  max: number,
  field: ProductField,
  errors: Partial<Record<ProductField, ProductInputError>>,
): number | null {
  const normalized = value
    .trim()
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[,，]/g, "");
  if (normalized === "") {
    return null;
  }
  if (!/^[0-9]+$/.test(normalized)) {
    errors[field] = "number_invalid";
    return null;
  }
  const number = Number(normalized);
  if (number < min || number > max) {
    errors[field] = "out_of_range";
    return null;
  }
  return number;
}

function choice<T extends string>(
  value: string,
  options: readonly T[],
  field: ProductField,
  errors: Partial<Record<ProductField, ProductInputError>>,
): T | null {
  if (value === "") {
    return null;
  }
  if (!(options as readonly string[]).includes(value)) {
    errors[field] = "choice_invalid";
    return null;
  }
  return value as T;
}

// 「受ける」(yes)か「受けない」(no)を選ぶ項目。選んでいないときは null にする。
function yesNo(
  value: string,
  field: ProductField,
  errors: Partial<Record<ProductField, ProductInputError>>,
): boolean | null {
  const selected = choice(value, ["yes", "no"] as const, field, errors);
  return selected === null ? null : selected === "yes";
}

function checked(value: string): boolean {
  return value === "on";
}

// 時刻の項目("HH:MM")。空なら null にする。
function time(
  value: string,
  errors: Partial<Record<ProductField, ProductInputError>>,
): string | null {
  const trimmed = value.trim();
  if (trimmed === "") {
    return null;
  }
  if (!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(trimmed)) {
    errors.sameDayOrderDeadline = "time_invalid";
    return null;
  }
  return trimmed;
}
