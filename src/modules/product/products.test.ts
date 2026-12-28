import { afterAll, describe, expect, it, vi } from "vitest";

import { createProducer } from "../../../tests/support/producer-fixtures";
import {
  createTestAnonClient,
  createTestSupabase,
} from "../../../tests/support/supabase";
import {
  archiveProduct,
  copyProduct,
  deleteDraftProduct,
  getOwnProduct,
  listOwnProducts,
  missingForPublish,
  OWN_HIDDEN_PRODUCTS_MAX,
  OWN_PRODUCTS_PAGE_SIZE,
  productListStatus,
  type ProductDeps,
  type ProductInput,
  type ProductValue,
  publishProduct,
  readSalesStopNote,
  SALES_STOP_NOTE_MAX_LENGTH,
  saveProduct,
  setProductSalesStopNote,
  setProductSalesStopped,
  unarchiveProduct,
  validateProductInput,
} from "./products";

// 商品(Issue #398。ENT-009)。
// 入力の確かめと、データベースの結果を画面に返す結果へ分ける処理は、データベースを置き換えて確かめる。
// データベースの行ごとの決まりと書き込みの関数が、実際にその結果を返すこと(森びとが自分の商品だけを読み書きできること、
// 合わない値を持てないこと、出品の条件を満たさない商品を公開できないこと)は、pgTAP のテスト
// (supabase/tests/database/products.test.sql)で確かめている。
// ログインしていない人が書き込みの関数を使えないことと、private のスキーマの関数を呼べないことは、ローカルの Supabase で確かめる。
// ログインしていない人が読める商品は、public-products.test.ts で確かめる。

const ACCESS_TOKEN = "access-token";
const PRODUCT_ID = "40000000-0000-4000-8000-000000000001";
const PRODUCER_ID = "30000000-0000-4000-8000-000000000001";
const OWNER = { accessToken: ACCESS_TOKEN, producerId: PRODUCER_ID };

const PHOTO_PATHS = [
  `${PRODUCER_ID}/50000000-0000-4000-8000-000000000001.jpg`,
  `${PRODUCER_ID}/50000000-0000-4000-8000-000000000002.jpg`,
];

const EMPTY_INPUT: ProductInput = {
  name: "",
  description: "",
  price: "",
  stock: "",
  labeling: "",
  unitLabel: "",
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
  acceptsBuyerReturns: "",
  returnFee: "",
  orderQuestion: "",
  orderAnswerRequired: "",
  photoPaths: [],
};

const EMPTY_VALUE: ProductValue = {
  name: null,
  description: null,
  price: null,
  stock: null,
  labeling: null,
  unitLabel: "個",
  taxRate: null,
  maxQuantity: null,
  fulfillmentMethod: null,
  shippingFeeType: null,
  flatShippingFee: null,
  freeShippingMinQuantity: null,
  regionalSize: null,
  regionalCool: null,
  noHokkaidoOkinawa: false,
  deliveryDays: null,
  acceptsDeliveryDate: false,
  preparationDays: null,
  sameDayOrderDeadline: null,
  pickupPlace: null,
  cancellationFeePercent: null,
  acceptsBuyerReturns: null,
  returnFee: null,
  orderQuestion: null,
  orderAnswerRequired: false,
  photoPaths: [],
};

const SHIPPING_INPUT: ProductInput = {
  ...EMPTY_INPUT,
  name: " りんご 5kg ",
  description: "\n朝どりのりんごです。\n",
  price: "３,０００",
  stock: "10",
  taxRate: "reduced",
  maxQuantity: "2",
  fulfillmentMethod: "shipping",
  shippingFeeType: "flat",
  flatShippingFee: "800",
  deliveryDays: "3",
  acceptsBuyerReturns: "no",
  photoPaths: PHOTO_PATHS,
};

const PICKUP_INPUT: ProductInput = {
  ...EMPTY_INPUT,
  name: "おにぎりの詰め合わせ",
  description: "注文を受けてから握ります。",
  price: "300",
  stock: "20",
  taxRate: "reduced",
  maxQuantity: "10",
  fulfillmentMethod: "pickup",
  preparationDays: "0",
  sameDayOrderDeadline: "15:00",
  pickupPlace: "森町森1-1 おにぎり屋",
  cancellationFeePercent: "20",
  acceptsBuyerReturns: "no",
  orderQuestion: "種類と数を書いてください",
  orderAnswerRequired: "on",
  photoPaths: [PHOTO_PATHS[0]],
};

describe("validateProductInput", () => {
  it("下書きは、項目がすべて空でも保存できる", () => {
    expect(validateProductInput(EMPTY_INPUT)).toEqual({
      ok: true,
      value: EMPTY_VALUE,
    });
  });

  it("数え方は、入れないときは「個」にし、入れたときは前後の空白を外し、10文字を超えるものは受け付けない(FR-322)", () => {
    expect(validateProductInput(EMPTY_INPUT)).toMatchObject({
      value: { unitLabel: "個" },
    });
    expect(
      validateProductInput({ ...EMPTY_INPUT, unitLabel: " パック " }),
    ).toMatchObject({ value: { unitLabel: "パック" } });
    expect(
      validateProductInput({ ...EMPTY_INPUT, unitLabel: "あ".repeat(10) }),
    ).toMatchObject({ ok: true });
    expect(
      validateProductInput({ ...EMPTY_INPUT, unitLabel: "あ".repeat(11) }),
    ).toEqual({ ok: false, errors: { unitLabel: "too_long" } });
  });

  it("発送する商品を、前後の空白を外し、全角の数字とカンマを直した形にする", () => {
    expect(validateProductInput(SHIPPING_INPUT)).toEqual({
      ok: true,
      value: {
        ...EMPTY_VALUE,
        name: "りんご 5kg",
        description: "朝どりのりんごです。",
        price: 3000,
        stock: 10,
        taxRate: "reduced",
        maxQuantity: 2,
        fulfillmentMethod: "shipping",
        shippingFeeType: "flat",
        flatShippingFee: 800,
        deliveryDays: 3,
        acceptsBuyerReturns: false,
        photoPaths: PHOTO_PATHS,
      },
    });
  });

  it("店で受け取る商品は、日時の指定を必ず受け、準備の日数は0日にできる", () => {
    const result = validateProductInput(PICKUP_INPUT);
    expect(result).toEqual({
      ok: true,
      value: {
        ...EMPTY_VALUE,
        name: "おにぎりの詰め合わせ",
        description: "注文を受けてから握ります。",
        price: 300,
        stock: 20,
        taxRate: "reduced",
        maxQuantity: 10,
        fulfillmentMethod: "pickup",
        acceptsDeliveryDate: true,
        preparationDays: 0,
        sameDayOrderDeadline: "15:00",
        pickupPlace: "森町森1-1 おにぎり屋",
        cancellationFeePercent: 20,
        acceptsBuyerReturns: false,
        orderQuestion: "種類と数を書いてください",
        orderAnswerRequired: true,
        photoPaths: [PHOTO_PATHS[0]],
      },
    });
  });

  it("店で受け取る商品では、送料と引渡時期の入力を捨てる", () => {
    const result = validateProductInput({
      ...PICKUP_INPUT,
      shippingFeeType: "flat",
      flatShippingFee: "800",
      noHokkaidoOkinawa: "on",
      deliveryDays: "3",
    });
    expect(result.ok && result.value).toMatchObject({
      shippingFeeType: null,
      flatShippingFee: null,
      noHokkaidoOkinawa: false,
      deliveryDays: null,
    });
  });

  it("発送する商品では、受け取る場所とキャンセル料の率の入力を捨てる", () => {
    const result = validateProductInput({
      ...SHIPPING_INPUT,
      pickupPlace: "森町",
      cancellationFeePercent: "20",
    });
    expect(result.ok && result.value).toMatchObject({
      pickupPlace: null,
      cancellationFeePercent: null,
    });
  });

  it("送料の決め方に合わない入力を捨てる", () => {
    const free = validateProductInput({
      ...SHIPPING_INPUT,
      shippingFeeType: "free",
      regionalSize: "60",
      regionalCool: "on",
    });
    expect(free.ok && free.value).toMatchObject({
      flatShippingFee: null,
      regionalSize: null,
      regionalCool: null,
    });
    const regional = validateProductInput({
      ...SHIPPING_INPUT,
      shippingFeeType: "regional",
      regionalSize: "120",
      regionalCool: "on",
      noHokkaidoOkinawa: "on",
    });
    expect(regional.ok && regional.value).toMatchObject({
      flatShippingFee: null,
      regionalSize: 120,
      regionalCool: true,
      noHokkaidoOkinawa: false,
    });
  });

  it("数量の上限は、空にできる(在庫の数まで買える。FR-025)", () => {
    const result = validateProductInput({ ...SHIPPING_INPUT, maxQuantity: "" });
    expect(result.ok && result.value).toMatchObject({ maxQuantity: null });
  });

  it("送料無料になる数は、全国一律と地域別の商品で残し、ほかの商品では捨てる(FR-346)", () => {
    const value = (change: Partial<ProductInput>) => {
      const result = validateProductInput({
        ...SHIPPING_INPUT,
        maxQuantity: "",
        freeShippingMinQuantity: "3",
        ...change,
      });
      return result.ok && result.value;
    };
    expect(value({})).toMatchObject({ freeShippingMinQuantity: 3 });
    expect(
      value({ shippingFeeType: "regional", regionalSize: "60" }),
    ).toMatchObject({ freeShippingMinQuantity: 3 });
    expect(value({ shippingFeeType: "free" })).toMatchObject({
      freeShippingMinQuantity: null,
    });
    expect(value({ ...PICKUP_INPUT, maxQuantity: "" })).toMatchObject({
      freeShippingMinQuantity: null,
    });
    expect(value({ freeShippingMinQuantity: "" })).toMatchObject({
      freeShippingMinQuantity: null,
    });
  });

  it("送料無料になる数は、2から99までで、数量の上限以下にする(FR-346)", () => {
    const check = (maxQuantity: string, freeShippingMinQuantity: string) =>
      validateProductInput({
        ...SHIPPING_INPUT,
        maxQuantity,
        freeShippingMinQuantity,
      });
    expect(check("", "2")).toMatchObject({ ok: true });
    expect(check("", "99")).toMatchObject({ ok: true });
    expect(check("3", "3")).toMatchObject({ ok: true });
    expect(check("", "1")).toEqual({
      ok: false,
      errors: { freeShippingMinQuantity: "out_of_range" },
    });
    expect(check("", "100")).toEqual({
      ok: false,
      errors: { freeShippingMinQuantity: "out_of_range" },
    });
    expect(check("2", "3")).toEqual({
      ok: false,
      errors: { freeShippingMinQuantity: "above_max_quantity" },
    });
  });

  it("返品の手数料は、返品を受ける、送料無料の商品と、送料無料になる数を入れた商品で残し、ほかの商品では捨てる", () => {
    const value = (change: Partial<ProductInput>) => {
      const result = validateProductInput({
        ...SHIPPING_INPUT,
        maxQuantity: "",
        shippingFeeType: "free",
        acceptsBuyerReturns: "yes",
        returnFee: "800",
        ...change,
      });
      return result.ok && result.value;
    };
    expect(value({})).toMatchObject({ returnFee: 800 });
    expect(
      value({ shippingFeeType: "flat", freeShippingMinQuantity: "3" }),
    ).toMatchObject({ returnFee: 800 });
    expect(
      value({
        shippingFeeType: "regional",
        regionalSize: "60",
        freeShippingMinQuantity: "2",
      }),
    ).toMatchObject({ returnFee: 800 });
    // 送料をもらう商品(送料無料になる数がない)では、もらった送料を返さないため、持たない。
    expect(value({ shippingFeeType: "flat" })).toMatchObject({
      returnFee: null,
    });
    expect(value({ acceptsBuyerReturns: "no" })).toMatchObject({
      returnFee: null,
    });
    expect(
      value({ ...PICKUP_INPUT, acceptsBuyerReturns: "yes", returnFee: "100" }),
    ).toMatchObject({ returnFee: null });
    expect(value({ returnFee: "" })).toMatchObject({ returnFee: null });
  });

  it("返品の手数料は、0円から価格までにする", () => {
    const check = (price: string, returnFee: string) =>
      validateProductInput({
        ...SHIPPING_INPUT,
        shippingFeeType: "free",
        acceptsBuyerReturns: "yes",
        price,
        returnFee,
      });
    expect(check("3000", "0")).toMatchObject({
      ok: true,
      value: { returnFee: 0 },
    });
    expect(check("3000", "3000")).toMatchObject({ ok: true });
    expect(check("3000", "3001")).toEqual({
      ok: false,
      errors: { returnFee: "above_price" },
    });
    expect(check("3000", "-1")).toMatchObject({
      ok: false,
      errors: { returnFee: expect.any(String) },
    });
    expect(check("3000", "abc")).toEqual({
      ok: false,
      errors: { returnFee: "number_invalid" },
    });
    // 価格が空の下書きでは、価格と比べない。
    expect(check("", "800")).toMatchObject({ ok: true });
  });

  it("日時の指定を受けない発送する商品では、準備の日数と締め切りの時刻の入力を捨てる", () => {
    const result = validateProductInput({
      ...SHIPPING_INPUT,
      preparationDays: "3",
      sameDayOrderDeadline: "15:00",
    });
    expect(result.ok && result.value).toMatchObject({
      acceptsDeliveryDate: false,
      preparationDays: null,
      sameDayOrderDeadline: null,
    });
  });

  it("準備の日数が0日でないときは、締め切りの時刻の入力を捨てる", () => {
    const result = validateProductInput({
      ...PICKUP_INPUT,
      preparationDays: "1",
    });
    expect(result.ok && result.value.sameDayOrderDeadline).toBeNull();
  });

  it("質問がないときは、答えを必須にしない", () => {
    const result = validateProductInput({
      ...EMPTY_INPUT,
      orderAnswerRequired: "on",
    });
    expect(result.ok && result.value.orderAnswerRequired).toBe(false);
  });

  it("「北海道と沖縄には送らない」は、送料無料と全国一律の商品で残す", () => {
    for (const shippingFeeType of ["free", "flat"]) {
      const result = validateProductInput({
        ...SHIPPING_INPUT,
        shippingFeeType,
        noHokkaidoOkinawa: "on",
      });
      expect(result.ok && result.value.noHokkaidoOkinawa).toBe(true);
    }
  });

  it("購入者の都合の返品を受けるときは true にする", () => {
    const result = validateProductInput({
      ...SHIPPING_INPUT,
      acceptsBuyerReturns: "yes",
    });
    expect(result.ok && result.value.acceptsBuyerReturns).toBe(true);
  });

  it("文の前後の空白と改行をすべて外し、数字と時刻の前後の空白も外す", () => {
    const result = validateProductInput({
      ...PICKUP_INPUT,
      name: "  \n おにぎり \n\n",
      stock: " 20 ",
      sameDayOrderDeadline: " 15:00 ",
    });
    expect(result.ok && result.value).toMatchObject({
      name: "おにぎり",
      stock: 20,
      sameDayOrderDeadline: "15:00",
    });
  });

  it("締め切りの時刻が空のときは、空のまま保存する(下書き)", () => {
    const result = validateProductInput({
      ...PICKUP_INPUT,
      sameDayOrderDeadline: "",
    });
    expect(result.ok && result.value.sameDayOrderDeadline).toBeNull();
  });

  it("範囲の上限ちょうどの値は、受け付ける", () => {
    const result = validateProductInput({
      ...SHIPPING_INPUT,
      price: "9999999",
      stock: "99999",
      maxQuantity: "99",
      flatShippingFee: "99999",
      deliveryDays: "30",
    });
    expect(result.ok).toBe(true);
  });

  it("通常の宅急便では、140以上のサイズを選べる", () => {
    const result = validateProductInput({
      ...SHIPPING_INPUT,
      shippingFeeType: "regional",
      regionalSize: "200",
    });
    expect(result.ok && result.value).toMatchObject({
      regionalSize: 200,
      regionalCool: false,
    });
  });

  it("送るときに CRLF になった改行を、LF にそろえて1文字と数える", () => {
    const line = "あ".repeat(99);
    const input = (orderQuestion: string) =>
      validateProductInput({ ...EMPTY_INPUT, orderQuestion });
    expect(input(`${line}\r\n${line}い`)).toMatchObject({
      ok: true,
      value: { orderQuestion: `${line}\n${line}い` },
    });
    expect(input(`${line}\r\n${line}いう`)).toEqual({
      ok: false,
      errors: { orderQuestion: "too_long" },
    });
  });

  it.each<[Partial<ProductInput>, keyof ProductInput, string]>([
    [{ name: "あ".repeat(41) }, "name", "too_long"],
    [{ description: "あ".repeat(3001) }, "description", "too_long"],
    [{ labeling: "あ".repeat(3001) }, "labeling", "too_long"],
    [{ shippingFeeType: "cash" }, "shippingFeeType", "choice_invalid"],
    [{ price: "49" }, "price", "out_of_range"],
    [{ price: "10000000" }, "price", "out_of_range"],
    [{ price: "1.5" }, "price", "number_invalid"],
    [{ price: "-1" }, "price", "number_invalid"],
    [{ stock: "100000" }, "stock", "out_of_range"],
    [{ maxQuantity: "0" }, "maxQuantity", "out_of_range"],
    [{ taxRate: "eight" }, "taxRate", "choice_invalid"],
    [{ fulfillmentMethod: "delivery" }, "fulfillmentMethod", "choice_invalid"],
    [{ flatShippingFee: "0" }, "flatShippingFee", "out_of_range"],
    [{ deliveryDays: "31" }, "deliveryDays", "out_of_range"],
    [{ acceptsBuyerReturns: "maybe" }, "acceptsBuyerReturns", "choice_invalid"],
  ])(
    "発送する商品の決まりに合わない入力は、誤りにする(%o)",
    (change, field, error) => {
      const result = validateProductInput({ ...SHIPPING_INPUT, ...change });
      expect(result).toEqual({ ok: false, errors: { [field]: error } });
    },
  );

  it.each<[Partial<ProductInput>, keyof ProductInput, string]>([
    [
      { shippingFeeType: "regional", regionalSize: "70" },
      "regionalSize",
      "choice_invalid",
    ],
    [
      { shippingFeeType: "regional", regionalSize: "40" },
      "regionalSize",
      "out_of_range",
    ],
    [
      { shippingFeeType: "regional", regionalSize: "140", regionalCool: "on" },
      "regionalSize",
      "cool_size_too_large",
    ],
    [
      { acceptsDeliveryDate: "on", preparationDays: "0" },
      "preparationDays",
      "out_of_range",
    ],
  ])("発送する商品の、送料と日時の指定の誤り(%o)", (change, field, error) => {
    const result = validateProductInput({ ...SHIPPING_INPUT, ...change });
    expect(result).toEqual({ ok: false, errors: { [field]: error } });
  });

  it.each<[Partial<ProductInput>, keyof ProductInput, string]>([
    [{ preparationDays: "28" }, "preparationDays", "out_of_range"],
    [{ sameDayOrderDeadline: "24:00" }, "sameDayOrderDeadline", "time_invalid"],
    [{ sameDayOrderDeadline: "9:00" }, "sameDayOrderDeadline", "time_invalid"],
    [
      { sameDayOrderDeadline: "a15:00" },
      "sameDayOrderDeadline",
      "time_invalid",
    ],
    [
      { sameDayOrderDeadline: "15:00a" },
      "sameDayOrderDeadline",
      "time_invalid",
    ],
    [
      { cancellationFeePercent: "101" },
      "cancellationFeePercent",
      "out_of_range",
    ],
    [{ pickupPlace: "あ".repeat(201) }, "pickupPlace", "too_long"],
    [{ orderQuestion: "あ".repeat(201) }, "orderQuestion", "too_long"],
  ])("店で受け取る商品の誤り(%o)", (change, field, error) => {
    const result = validateProductInput({ ...PICKUP_INPUT, ...change });
    expect(result).toEqual({ ok: false, errors: { [field]: error } });
  });

  it("写真は、8枚までを、並び順のまま受け取る(FR-328)", () => {
    const paths = Array.from(
      { length: 9 },
      (_, i) =>
        `${PRODUCER_ID}/50000000-0000-4000-8000-00000000000${9 - i}.jpg`,
    );
    const eight = validateProductInput({
      ...EMPTY_INPUT,
      photoPaths: paths.slice(0, 8),
    });
    expect(eight.ok && eight.value.photoPaths).toEqual(paths.slice(0, 8));
    expect(validateProductInput({ ...EMPTY_INPUT, photoPaths: paths })).toEqual(
      { ok: false, errors: { photoPaths: "out_of_range" } },
    );
  });

  it.each([
    [[PHOTO_PATHS[0], PHOTO_PATHS[0]]],
    [[`x${PHOTO_PATHS[0]}`]],
    [[`${PHOTO_PATHS[0]}x`]],
    [["https://example.com/a.jpg"]],
    [[""]],
  ])("写真の場所の形でない値と、重なりは、誤りにする(%o)", (photoPaths) => {
    expect(validateProductInput({ ...EMPTY_INPUT, photoPaths })).toEqual({
      ok: false,
      errors: { photoPaths: "choice_invalid" },
    });
  });

  it("長さは、サロゲートペアの文字を1文字と数える(データベースの char_length と同じ)", () => {
    expect(
      validateProductInput({ ...SHIPPING_INPUT, name: "𠮷".repeat(40) }).ok,
    ).toBe(true);
  });
});

describe("missingForPublish", () => {
  const shipping = validateProductInput(SHIPPING_INPUT);
  const pickup = validateProductInput(PICKUP_INPUT);
  if (!shipping.ok || !pickup.ok) {
    throw new Error("用意の入力が正しくありません");
  }

  it("公開の条件を満たす商品は、足りない項目がない", () => {
    expect(missingForPublish(shipping.value)).toEqual([]);
    expect(missingForPublish(pickup.value)).toEqual([]);
  });

  it("空の下書きでは、どの受け渡しの方法にも要る項目を返す", () => {
    expect(missingForPublish(EMPTY_VALUE)).toEqual([
      "photoPaths",
      "name",
      "description",
      "price",
      "stock",
      "taxRate",
      "fulfillmentMethod",
      "acceptsBuyerReturns",
    ]);
  });

  it("数量の上限がなくても、公開に足りない項目にしない(FR-036)", () => {
    expect(missingForPublish({ ...shipping.value, maxQuantity: null })).toEqual(
      [],
    );
    expect(missingForPublish({ ...pickup.value, maxQuantity: null })).toEqual(
      [],
    );
  });

  it("発送する商品では、送料の決め方と引渡時期を求める", () => {
    expect(
      missingForPublish({
        ...shipping.value,
        shippingFeeType: null,
        flatShippingFee: null,
        deliveryDays: null,
      }),
    ).toEqual(["shippingFeeType", "deliveryDays"]);
    expect(
      missingForPublish({ ...shipping.value, flatShippingFee: null }),
    ).toEqual(["flatShippingFee"]);
    expect(
      missingForPublish({
        ...shipping.value,
        shippingFeeType: "regional",
        flatShippingFee: null,
        regionalCool: false,
      }),
    ).toEqual(["regionalSize"]);
    expect(
      missingForPublish({
        ...shipping.value,
        shippingFeeType: "regional",
        flatShippingFee: null,
        regionalSize: 100,
        regionalCool: false,
      }),
    ).toEqual([]);
    expect(
      missingForPublish({ ...shipping.value, acceptsDeliveryDate: true }),
    ).toEqual(["preparationDays"]);
  });

  it("店で受け取る商品では、受け取る場所、キャンセル料の率、準備の日数、当日の締め切りの時刻を求める", () => {
    expect(
      missingForPublish({
        ...pickup.value,
        pickupPlace: null,
        cancellationFeePercent: null,
        sameDayOrderDeadline: null,
      }),
    ).toEqual([
      "pickupPlace",
      "cancellationFeePercent",
      "sameDayOrderDeadline",
    ]);
    expect(
      missingForPublish({
        ...pickup.value,
        preparationDays: null,
        sameDayOrderDeadline: null,
      }),
    ).toEqual(["preparationDays"]);
  });
});

type Result = { data: unknown; error: unknown; count?: number | null };

// その人のログインの状態のクライアントを置き換える。表の読み取りと、データベースの関数の呼び出しに、決めた結果を返す。
// results に配列を渡すと、読み取りのたびに、順に返す(同じ関数の中で2回読む処理を確かめるため)。
function fakeUserClient(results: Result | Result[]) {
  const queue = Array.isArray(results) ? [...results] : null;
  const result = Array.isArray(results) ? results[0] : results;
  const next = () => (queue && queue.length > 0 ? queue.shift()! : result);
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    filter: vi.fn(() => query),
    is: vi.fn(() => query),
    not: vi.fn(() => query),
    order: vi.fn(() => query),
    range: vi.fn(() => query),
    limit: vi.fn(() => query),
    maybeSingle: vi.fn(async () => result),
    then: (resolve: (value: Result) => unknown) => resolve(next()),
  };
  const from = vi.fn(() => query);
  const rpc = vi.fn(async () => result);
  const createUserClient = vi.fn(() => ({ from, rpc }));
  const deps = { createUserClient } as unknown as ProductDeps;
  return { deps, createUserClient, from, query, rpc };
}

const ROW = {
  id: PRODUCT_ID,
  status: "published",
  name: "おにぎりの詰め合わせ",
  description: "注文を受けてから握ります。",
  price: 300,
  stock: 20,
  labeling: null,
  unit_label: "パック",
  tax_rate: "reduced",
  max_quantity: 10,
  fulfillment_method: "pickup",
  shipping_fee_type: null,
  flat_shipping_fee: null,
  free_shipping_min_quantity: null,
  regional_size: null,
  regional_cool: null,
  no_hokkaido_okinawa: false,
  delivery_days: null,
  accepts_delivery_date: true,
  preparation_days: 0,
  same_day_order_deadline: "15:00:00",
  pickup_place: "森町森1-1 おにぎり屋",
  cancellation_fee_percent: 20,
  accepts_buyer_returns: false,
  return_fee: null,
  order_question: "種類と数を書いてください",
  order_answer_required: true,
  photo_paths: PHOTO_PATHS,
  sales_stopped: true,
  sales_stop_note: "次は6月ごろに販売します",
  license_confirmed_at: "2026-12-20T06:00:00+00:00",
  published_at: "2026-12-20T06:00:00+00:00",
  updated_at: "2026-12-20T06:30:00+00:00",
  version: 3,
};

describe("getOwnProduct と listOwnProducts", () => {
  it("表の行を、画面の形にする(締め切りの時刻は HH:MM にする)", async () => {
    const fake = fakeUserClient({ data: ROW, error: null });
    const product = await getOwnProduct(fake.deps, OWNER, PRODUCT_ID);
    expect(fake.createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(fake.from).toHaveBeenCalledWith("products");
    expect(fake.query.eq).toHaveBeenCalledWith("id", PRODUCT_ID);
    // 行ごとの決まりに任せず、その森びとの商品に絞る(購入者に見せる読み取りの決まりを足しても、ほかの森びとの商品を返さない)。
    expect(fake.query.eq).toHaveBeenCalledWith("producer_id", PRODUCER_ID);
    expect(product).toMatchObject({
      productId: PRODUCT_ID,
      status: "published",
      fulfillmentMethod: "pickup",
      sameDayOrderDeadline: "15:00",
      salesStopped: true,
      salesStopNote: "次は6月ごろに販売します",
      unitLabel: "パック",
      photoPaths: PHOTO_PATHS,
      version: 3,
      licenseConfirmedAt: "2026-12-20T06:00:00+00:00",
    });
  });

  it("下書きの行と、締め切りの時刻がない行を読む", async () => {
    const fake = fakeUserClient({
      data: { ...ROW, status: "draft", same_day_order_deadline: null },
      error: null,
    });
    const product = await getOwnProduct(fake.deps, OWNER, PRODUCT_ID);
    expect(product).toMatchObject({
      status: "draft",
      sameDayOrderDeadline: null,
    });
    expect(fake.query.select).toHaveBeenCalledWith(
      expect.stringContaining("same_day_order_deadline"),
    );
  });

  it("データベースの誤りは、そのまま投げる", async () => {
    const error = new Error("database");
    const fake = fakeUserClient({ data: null, error });
    await expect(getOwnProduct(fake.deps, OWNER, PRODUCT_ID)).rejects.toBe(
      error,
    );
  });

  it("自分の商品にないときは null を返す", async () => {
    const fake = fakeUserClient({ data: null, error: null });
    expect(await getOwnProduct(fake.deps, OWNER, PRODUCT_ID)).toBeNull();
  });

  it("商品の id の形でない値は、データベースに渡さずに null を返す", async () => {
    const fake = fakeUserClient({ data: null, error: null });
    expect(await getOwnProduct(fake.deps, OWNER, "not-a-uuid")).toBeNull();
    expect(await getOwnProduct(fake.deps, OWNER, `x${PRODUCT_ID}`)).toBeNull();
    expect(await getOwnProduct(fake.deps, OWNER, `${PRODUCT_ID}x`)).toBeNull();
    expect(fake.createUserClient).not.toHaveBeenCalled();
  });

  const SUMMARY_COLUMNS =
    "id, status, name, price, stock, unit_label, sales_stopped, sales_stop_note, updated_at, hidden_at, photo_paths";
  const NONE = { data: [], error: null, count: null };

  it("「公開中」のタブは、公開停止でない公開した商品の1ページ分を、新しく登録したものから並べて読み、ほかのタブの数と、公開停止の商品も読む", async () => {
    const hiddenRow = {
      ...ROW,
      id: "22222222-2222-4222-8222-222222222222",
      hidden_at: "2026-12-27T01:00:00+00:00",
    };
    const fake = fakeUserClient([
      { data: [{ ...ROW, hidden_at: null }], error: null, count: 23 },
      { data: null, error: null, count: 4 },
      { data: null, error: null, count: 2 },
      { data: [hiddenRow], error: null, count: null },
    ]);
    const page = await listOwnProducts(fake.deps, OWNER, 3, "published");
    expect(fake.createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(fake.from).toHaveBeenCalledWith("products");
    expect(fake.query.select).toHaveBeenNthCalledWith(1, SUMMARY_COLUMNS, {
      count: "exact",
    });
    // 行ごとの決まりに任せず、その森びとの商品に絞る。件数も、その森びとの商品の数になる。
    expect(fake.query.eq).toHaveBeenNthCalledWith(
      1,
      "producer_id",
      PRODUCER_ID,
    );
    expect(fake.query.eq).toHaveBeenNthCalledWith(2, "status", "published");
    // 管理者が公開停止にしている商品は、どのタブにも入れない。
    expect(fake.query.is).toHaveBeenNthCalledWith(1, "hidden_at", null);
    expect(fake.query.order).toHaveBeenNthCalledWith(1, "created_at", {
      ascending: false,
    });
    expect(fake.query.order).toHaveBeenNthCalledWith(2, "id");
    // 3ページ目は、21件目から30件目(0 から数えて 20 から 29)。
    expect(OWN_PRODUCTS_PAGE_SIZE).toBe(10);
    expect(fake.query.range).toHaveBeenCalledWith(20, 29);
    // ほかのタブ(非公開、下書き)の商品の数は、行を読まずに数える。公開停止の商品は、数えない。
    expect(fake.query.select).toHaveBeenNthCalledWith(2, "id", {
      count: "exact",
      head: true,
    });
    expect(fake.query.eq).toHaveBeenNthCalledWith(
      3,
      "producer_id",
      PRODUCER_ID,
    );
    expect(fake.query.eq).toHaveBeenNthCalledWith(4, "status", "archived");
    expect(fake.query.is).toHaveBeenNthCalledWith(2, "hidden_at", null);
    expect(fake.query.select).toHaveBeenNthCalledWith(3, "id", {
      count: "exact",
      head: true,
    });
    expect(fake.query.eq).toHaveBeenNthCalledWith(6, "status", "draft");
    expect(fake.query.is).toHaveBeenNthCalledWith(3, "hidden_at", null);
    // 公開停止の商品は、状態に関わらず、その森びとのものを、公開停止にした日時の新しい順に読む。
    expect(fake.query.select).toHaveBeenNthCalledWith(4, SUMMARY_COLUMNS);
    expect(fake.query.eq).toHaveBeenNthCalledWith(
      7,
      "producer_id",
      PRODUCER_ID,
    );
    expect(fake.query.eq).toHaveBeenCalledTimes(7);
    expect(fake.query.not).toHaveBeenCalledWith("hidden_at", "is", null);
    expect(fake.query.order).toHaveBeenNthCalledWith(3, "hidden_at", {
      ascending: false,
    });
    expect(fake.query.limit).toHaveBeenCalledWith(OWN_HIDDEN_PRODUCTS_MAX);
    expect(page).toEqual({
      products: [
        {
          productId: PRODUCT_ID,
          status: "published",
          name: "おにぎりの詰め合わせ",
          price: 300,
          stock: 20,
          unitLabel: "パック",
          salesStopped: true,
          salesStopNote: "次は6月ごろに販売します",
          updatedAt: "2026-12-20T06:30:00+00:00",
          hiddenAt: null,
          photoPath: PHOTO_PATHS[0],
        },
      ],
      counts: { published: 23, private: 4, draft: 2 },
      hidden: [
        expect.objectContaining({
          productId: "22222222-2222-4222-8222-222222222222",
          hiddenAt: "2026-12-27T01:00:00+00:00",
        }),
      ],
    });
  });

  it("「非公開」のタブは、森びとが非公開にした商品(状態の値は archived)だけを読み、ほかのタブの数も数える", async () => {
    const fake = fakeUserClient([
      {
        data: [{ ...ROW, status: "archived", photo_paths: [] }],
        error: null,
        count: 1,
      },
      { data: null, error: null, count: 7 },
      { data: null, error: null, count: 3 },
      NONE,
    ]);
    const page = await listOwnProducts(fake.deps, OWNER, 1, "private");
    expect(fake.query.eq).toHaveBeenNthCalledWith(2, "status", "archived");
    expect(fake.query.eq).toHaveBeenNthCalledWith(4, "status", "published");
    expect(fake.query.eq).toHaveBeenNthCalledWith(6, "status", "draft");
    expect(page.products[0]).toMatchObject({
      status: "archived",
      photoPath: null,
    });
    expect(page.counts).toEqual({ published: 7, private: 1, draft: 3 });
    expect(page.hidden).toEqual([]);
  });

  it("「下書き」のタブは、下書きだけを読む。1ページ目は、1件目から10件目を読む", async () => {
    const fake = fakeUserClient([
      {
        data: [{ ...ROW, status: "draft", name: null, price: null }],
        error: null,
        count: 1,
      },
      { data: null, error: null, count: 5 },
      { data: null, error: null, count: 0 },
      NONE,
    ]);
    const page = await listOwnProducts(fake.deps, OWNER, 1, "draft");
    expect(fake.query.eq).toHaveBeenNthCalledWith(2, "status", "draft");
    expect(fake.query.eq).toHaveBeenNthCalledWith(4, "status", "published");
    expect(fake.query.eq).toHaveBeenNthCalledWith(6, "status", "archived");
    expect(fake.query.range).toHaveBeenCalledWith(0, 9);
    expect(page.products[0]).toMatchObject({
      status: "draft",
      name: null,
      price: null,
    });
    expect(page.counts).toEqual({ published: 5, private: 0, draft: 1 });
  });

  it("商品の数より後ろのページは、商品を返さず、そのタブの商品の数を数え直して返す", async () => {
    const fake = fakeUserClient([
      {
        data: null,
        error: { code: "PGRST103", message: "Requested range not satisfiable" },
        count: null,
      },
      { data: null, error: null, count: 2 },
      { data: null, error: null, count: 3 },
      {
        data: [{ ...ROW, hidden_at: "2026-12-27T01:00:00+00:00" }],
        error: null,
      },
      { data: null, error: null, count: 11 },
    ]);
    const page = await listOwnProducts(fake.deps, OWNER, 9, "published");
    expect(page).toEqual({
      products: [],
      counts: { published: 11, private: 2, draft: 3 },
      hidden: [expect.objectContaining({ productId: PRODUCT_ID })],
    });
    expect(fake.query.select).toHaveBeenNthCalledWith(5, "id", {
      count: "exact",
      head: true,
    });
    expect(fake.query.eq).toHaveBeenNthCalledWith(
      8,
      "producer_id",
      PRODUCER_ID,
    );
    expect(fake.query.eq).toHaveBeenNthCalledWith(9, "status", "published");
    expect(fake.query.is).toHaveBeenNthCalledWith(4, "hidden_at", null);
  });

  it("数え直し、ほかのタブの数え、公開停止の商品の読み取りが誤りを返したときと、ほかの誤りは、そのまま投げる", async () => {
    const countError = new Error("count");
    const retried = fakeUserClient([
      { data: null, error: { code: "PGRST103" }, count: null },
      { data: null, error: null, count: 0 },
      { data: null, error: null, count: 0 },
      NONE,
      { data: null, error: countError, count: null },
    ]);
    await expect(
      listOwnProducts(retried.deps, OWNER, 9, "published"),
    ).rejects.toBe(countError);
    const firstError = new Error("first");
    const firstFailed = fakeUserClient([
      { data: [ROW], error: null, count: 1 },
      { data: null, error: firstError, count: null },
      { data: null, error: null, count: 0 },
      NONE,
    ]);
    await expect(
      listOwnProducts(firstFailed.deps, OWNER, 1, "published"),
    ).rejects.toBe(firstError);
    const secondError = new Error("second");
    const secondFailed = fakeUserClient([
      { data: [ROW], error: null, count: 1 },
      { data: null, error: null, count: 0 },
      { data: null, error: secondError, count: null },
      NONE,
    ]);
    await expect(
      listOwnProducts(secondFailed.deps, OWNER, 1, "published"),
    ).rejects.toBe(secondError);
    const hiddenError = new Error("hidden");
    const hiddenFailed = fakeUserClient([
      { data: [ROW], error: null, count: 1 },
      { data: null, error: null, count: 0 },
      { data: null, error: null, count: 0 },
      { data: null, error: hiddenError, count: null },
    ]);
    await expect(
      listOwnProducts(hiddenFailed.deps, OWNER, 1, "published"),
    ).rejects.toBe(hiddenError);
    const other = { code: "42501", message: "permission denied" };
    const failed = fakeUserClient([
      { data: null, error: other, count: null },
      { data: null, error: null, count: 0 },
      { data: null, error: null, count: 0 },
      NONE,
    ]);
    await expect(
      listOwnProducts(failed.deps, OWNER, 1, "published"),
    ).rejects.toBe(other);
    expect(failed.query.select).toHaveBeenCalledTimes(4);
  });

  it("ほかのタブの商品の数を読めなかったときは投げる", async () => {
    const fake = fakeUserClient([
      { data: [ROW], error: null, count: 1 },
      { data: null, error: null, count: null },
      { data: null, error: null, count: 0 },
      NONE,
    ]);
    await expect(
      listOwnProducts(fake.deps, OWNER, 1, "published"),
    ).rejects.toThrow("商品の数");
  });

  it("決めていない商品の状態は、誤りとして投げる", async () => {
    const listed = fakeUserClient([
      { data: [{ ...ROW, status: "hidden" }], error: null, count: 1 },
      { data: null, error: null, count: 0 },
      { data: null, error: null, count: 0 },
      NONE,
    ]);
    await expect(
      listOwnProducts(listed.deps, OWNER, 1, "published"),
    ).rejects.toThrow("商品の状態が正しくありません");
    const hiddenListed = fakeUserClient([
      { data: [ROW], error: null, count: 1 },
      { data: null, error: null, count: 0 },
      { data: null, error: null, count: 0 },
      { data: [{ ...ROW, status: "hidden" }], error: null, count: null },
    ]);
    await expect(
      listOwnProducts(hiddenListed.deps, OWNER, 1, "published"),
    ).rejects.toThrow("商品の状態が正しくありません");
    const single = fakeUserClient({
      data: { ...ROW, status: "hidden" },
      error: null,
    });
    await expect(getOwnProduct(single.deps, OWNER, PRODUCT_ID)).rejects.toThrow(
      "商品の状態が正しくありません",
    );
  });

  it("森びとが非公開にした商品(状態の値は archived)を1つ読む", async () => {
    const fake = fakeUserClient({
      data: { ...ROW, status: "archived" },
      error: null,
    });
    expect(await getOwnProduct(fake.deps, OWNER, PRODUCT_ID)).toMatchObject({
      status: "archived",
    });
  });

  it("森びとの id の形でない値は、データベースに渡さずに投げる", async () => {
    const fake = fakeUserClient({ data: [], error: null, count: 0 });
    const owner = { accessToken: ACCESS_TOKEN, producerId: "not-a-uuid" };
    await expect(
      listOwnProducts(fake.deps, owner, 1, "published"),
    ).rejects.toThrow("森びとの id");
    await expect(getOwnProduct(fake.deps, owner, PRODUCT_ID)).rejects.toThrow(
      "森びとの id",
    );
    expect(fake.createUserClient).not.toHaveBeenCalled();
  });

  it("ページの番号が 1 より小さいか整数でないときは、データベースを読まずに投げる", async () => {
    const fake = fakeUserClient({ data: [], error: null, count: 0 });
    for (const page of [0, -1, 1.5, Number.NaN]) {
      await expect(
        listOwnProducts(fake.deps, OWNER, page, "published"),
      ).rejects.toThrow("ページの番号");
    }
    expect(fake.createUserClient).not.toHaveBeenCalled();
  });

  it("商品の数を読めなかったときは投げる", async () => {
    const fake = fakeUserClient({ data: [], error: null, count: null });
    await expect(
      listOwnProducts(fake.deps, OWNER, 1, "published"),
    ).rejects.toThrow("商品の数");
  });
});

describe("productListStatus", () => {
  it("下書きは、在庫や販売の停止に関わらず「下書き」", () => {
    expect(
      productListStatus({ status: "draft", salesStopped: true, stock: 0 }),
    ).toBe("draft");
  });

  it("販売を止めた商品は、在庫が0でも「販売停止中」(FR-034 と同じ順)", () => {
    expect(
      productListStatus({ status: "published", salesStopped: true, stock: 0 }),
    ).toBe("stopped");
    expect(
      productListStatus({ status: "published", salesStopped: true, stock: 5 }),
    ).toBe("stopped");
  });

  it("販売中で在庫が0の商品は「在庫切れ」、1以上は「販売中」", () => {
    expect(
      productListStatus({ status: "published", salesStopped: false, stock: 0 }),
    ).toBe("soldOut");
    expect(
      productListStatus({ status: "published", salesStopped: false, stock: 1 }),
    ).toBe("selling");
  });

  it("管理者が公開停止にした商品は、販売中でも、販売を止めていても、在庫が0でも「公開停止」(FR-177)", () => {
    const hiddenAt = "2026-12-27T01:00:00Z";
    for (const [salesStopped, stock] of [
      [false, 5],
      [true, 5],
      [false, 0],
    ] as const) {
      expect(
        productListStatus({
          status: "published",
          salesStopped,
          stock,
          hiddenAt,
        }),
      ).toBe("hidden");
    }
  });

  it("森びとが非公開にした商品(状態の値は archived)は、販売を止めていても、在庫が0でも「非公開」", () => {
    for (const [salesStopped, stock] of [
      [false, 5],
      [true, 5],
      [false, 0],
    ] as const) {
      expect(
        productListStatus({ status: "archived", salesStopped, stock }),
      ).toBe("archived");
    }
  });

  it("森びとが非公開にした商品も、管理者が公開停止にしていれば「公開停止」(森びとが自分では戻せないことが分かるようにする)", () => {
    expect(
      productListStatus({
        status: "archived",
        salesStopped: true,
        stock: 5,
        hiddenAt: "2026-12-27T01:00:00Z",
      }),
    ).toBe("hidden");
  });

  it("公開停止にした日時が null の商品は、今までどおりの札になる", () => {
    expect(
      productListStatus({
        status: "published",
        salesStopped: false,
        stock: 1,
        hiddenAt: null,
      }),
    ).toBe("selling");
  });
});

describe("saveProduct と copyProduct", () => {
  it("空の値は渡さず、真偽の値はいつも渡す", async () => {
    const fake = fakeUserClient({
      data: { status: "saved", product_id: PRODUCT_ID, version: 1 },
      error: null,
    });
    const result = await saveProduct(fake.deps, ACCESS_TOKEN, null, {
      ...EMPTY_VALUE,
      name: "りんご",
      photoPaths: PHOTO_PATHS,
    });
    expect(fake.rpc).toHaveBeenCalledWith("product_save", {
      p_no_hokkaido_okinawa: false,
      p_accepts_delivery_date: false,
      p_order_answer_required: false,
      p_name: "りんご",
      p_unit_label: "個",
      p_photo_paths: PHOTO_PATHS,
    });
    expect(result).toEqual({
      status: "saved",
      productId: PRODUCT_ID,
      version: 1,
    });
  });

  it("返品の手数料は、入れたときだけ渡す", async () => {
    const fake = fakeUserClient({
      data: { status: "saved", product_id: PRODUCT_ID, version: 1 },
      error: null,
    });
    await saveProduct(fake.deps, ACCESS_TOKEN, null, {
      ...EMPTY_VALUE,
      returnFee: 800,
    });
    expect(fake.rpc).toHaveBeenCalledWith(
      "product_save",
      expect.objectContaining({ p_return_fee: 800 }),
    );
    await saveProduct(fake.deps, ACCESS_TOKEN, null, EMPTY_VALUE);
    expect(fake.rpc).toHaveBeenLastCalledWith(
      "product_save",
      expect.not.objectContaining({ p_return_fee: expect.anything() }),
    );
  });

  it("直すときは、商品の id と、画面を開いたときの版の番号を渡す", async () => {
    const fake = fakeUserClient({
      data: { status: "invalid", product_id: null, version: null },
      error: null,
    });
    const result = await saveProduct(
      fake.deps,
      ACCESS_TOKEN,
      { productId: PRODUCT_ID, version: 3 },
      EMPTY_VALUE,
    );
    expect(fake.rpc).toHaveBeenCalledWith(
      "product_save",
      expect.objectContaining({
        p_product_id: PRODUCT_ID,
        p_expected_version: 3,
      }),
    );
    expect(result).toEqual({ status: "invalid" });
  });

  it.each(["conflict", "fulfillment_locked", "photo_missing"] as const)(
    "保存の結果 %s をそのまま返す",
    async (status) => {
      const fake = fakeUserClient({
        data: { status, product_id: null, version: null },
        error: null,
      });
      expect(
        await saveProduct(
          fake.deps,
          ACCESS_TOKEN,
          { productId: PRODUCT_ID, version: 3 },
          EMPTY_VALUE,
        ),
      ).toEqual({ status });
    },
  );

  it("コピーは、新しい下書きの id と版の番号を返す", async () => {
    const fake = fakeUserClient({
      data: { status: "saved", product_id: PRODUCT_ID, version: 1 },
      error: null,
    });
    expect(await copyProduct(fake.deps, ACCESS_TOKEN, PRODUCT_ID)).toEqual({
      status: "saved",
      productId: PRODUCT_ID,
      version: 1,
    });
  });

  it.each(["not_found", "not_producer"] as const)(
    "%s をそのまま返す",
    async (status) => {
      const fake = fakeUserClient({
        data: { status, product_id: null, version: null },
        error: null,
      });
      expect(await copyProduct(fake.deps, ACCESS_TOKEN, PRODUCT_ID)).toEqual({
        status,
      });
      expect(fake.rpc).toHaveBeenCalledWith("product_copy", {
        p_product_id: PRODUCT_ID,
      });
    },
  );

  it("保存していない結果は、商品の id があっても、そのまま返す", async () => {
    const fake = fakeUserClient({
      data: { status: "not_found", product_id: PRODUCT_ID, version: 2 },
      error: null,
    });
    expect(
      await saveProduct(
        fake.deps,
        ACCESS_TOKEN,
        { productId: PRODUCT_ID, version: 1 },
        EMPTY_VALUE,
      ),
    ).toEqual({ status: "not_found" });
  });

  it.each([
    { status: "saved", product_id: null, version: 1 },
    { status: "saved", product_id: PRODUCT_ID, version: null },
    { status: "unknown", product_id: null, version: null },
  ])("決めていない結果は、誤りとして投げる(%o)", async (data) => {
    const fake = fakeUserClient({ data, error: null });
    await expect(
      saveProduct(fake.deps, ACCESS_TOKEN, null, EMPTY_VALUE),
    ).rejects.toThrow("商品の保存の結果が正しくありません");
  });
});

describe("publishProduct と setProductSalesStopped", () => {
  it.each([
    "published",
    "not_draft",
    "cannot_publish",
    "license_not_confirmed",
    "legal_notice_missing",
    "shipping_origin_missing",
    "incomplete",
    "not_found",
    "not_producer",
  ])("公開の結果 %s をそのまま返す", async (data) => {
    const fake = fakeUserClient({ data, error: null });
    expect(
      await publishProduct(fake.deps, ACCESS_TOKEN, PRODUCT_ID, true),
    ).toBe(data);
    expect(fake.rpc).toHaveBeenCalledWith("product_publish", {
      p_product_id: PRODUCT_ID,
      p_license_confirmed: true,
    });
  });

  it("決めていない公開の結果は、誤りとして投げる", async () => {
    const fake = fakeUserClient({ data: "unknown", error: null });
    await expect(
      publishProduct(fake.deps, ACCESS_TOKEN, PRODUCT_ID, true),
    ).rejects.toThrow("商品の公開の結果が正しくありません");
  });

  it.each(["saved", "not_published", "invalid", "not_found", "not_producer"])(
    "販売の停止の結果 %s をそのまま返す",
    async (data) => {
      const fake = fakeUserClient({ data, error: null });
      expect(
        await setProductSalesStopped(fake.deps, ACCESS_TOKEN, PRODUCT_ID, true),
      ).toBe(data);
      expect(fake.rpc).toHaveBeenCalledWith("product_set_sales_stopped", {
        p_product_id: PRODUCT_ID,
        p_stopped: true,
      });
    },
  );

  it("止めるときは、一言を渡す。一言がないときは渡さない(データベースの関数で空になり、前の一言が消える)", async () => {
    const withNote = fakeUserClient({ data: "saved", error: null });
    await setProductSalesStopped(
      withNote.deps,
      ACCESS_TOKEN,
      PRODUCT_ID,
      true,
      "次は6月ごろに販売します",
    );
    expect(withNote.rpc).toHaveBeenCalledWith("product_set_sales_stopped", {
      p_product_id: PRODUCT_ID,
      p_stopped: true,
      p_note: "次は6月ごろに販売します",
    });
    const withoutNote = fakeUserClient({ data: "saved", error: null });
    await setProductSalesStopped(
      withoutNote.deps,
      ACCESS_TOKEN,
      PRODUCT_ID,
      true,
      null,
    );
    expect(withoutNote.rpc).toHaveBeenCalledWith("product_set_sales_stopped", {
      p_product_id: PRODUCT_ID,
      p_stopped: true,
    });
  });

  it("再開するときは、一言を渡さない(データベースの関数も、再開では一言を変えない)", async () => {
    const fake = fakeUserClient({ data: "saved", error: null });
    await setProductSalesStopped(
      fake.deps,
      ACCESS_TOKEN,
      PRODUCT_ID,
      false,
      "使わない一言",
    );
    expect(fake.rpc).toHaveBeenCalledWith("product_set_sales_stopped", {
      p_product_id: PRODUCT_ID,
      p_stopped: false,
    });
  });

  it("決めていない販売の停止の結果は、誤りとして投げる", async () => {
    const fake = fakeUserClient({ data: "unknown", error: null });
    await expect(
      setProductSalesStopped(fake.deps, ACCESS_TOKEN, PRODUCT_ID, true),
    ).rejects.toThrow("販売の停止の結果が正しくありません");
  });

  it("データベースの誤りは、そのまま投げる", async () => {
    const error = new Error("database");
    const fake = fakeUserClient({ data: null, error });
    await expect(
      publishProduct(fake.deps, ACCESS_TOKEN, PRODUCT_ID, true),
    ).rejects.toBe(error);
    await expect(
      setProductSalesStopped(fake.deps, ACCESS_TOKEN, PRODUCT_ID, false),
    ).rejects.toBe(error);
    await expect(
      saveProduct(fake.deps, ACCESS_TOKEN, null, EMPTY_VALUE),
    ).rejects.toBe(error);
    await expect(copyProduct(fake.deps, ACCESS_TOKEN, PRODUCT_ID)).rejects.toBe(
      error,
    );
    await expect(
      listOwnProducts(fake.deps, OWNER, 1, "published"),
    ).rejects.toBe(error);
    await expect(
      archiveProduct(fake.deps, ACCESS_TOKEN, PRODUCT_ID),
    ).rejects.toBe(error);
    await expect(
      unarchiveProduct(fake.deps, ACCESS_TOKEN, PRODUCT_ID),
    ).rejects.toBe(error);
    await expect(
      deleteDraftProduct(fake.deps, ACCESS_TOKEN, PRODUCT_ID),
    ).rejects.toBe(error);
  });
});

describe("setProductSalesStopNote", () => {
  it.each([
    "saved",
    "not_stopped",
    "not_published",
    "invalid",
    "not_found",
    "not_producer",
  ])("一言の保存の結果 %s をそのまま返す", async (data) => {
    const fake = fakeUserClient({ data, error: null });
    expect(
      await setProductSalesStopNote(
        fake.deps,
        ACCESS_TOKEN,
        PRODUCT_ID,
        "冬に戻ります",
      ),
    ).toBe(data);
    // 販売の停止の関数は呼ばない(販売中の商品を止めないため)。
    expect(fake.rpc).toHaveBeenCalledTimes(1);
    expect(fake.rpc).toHaveBeenCalledWith("product_set_sales_stop_note", {
      p_product_id: PRODUCT_ID,
      p_note: "冬に戻ります",
    });
  });

  it("一言がないときは、一言を渡さない(データベースの関数で空になり、一言が消える)", async () => {
    const fake = fakeUserClient({ data: "saved", error: null });
    await setProductSalesStopNote(fake.deps, ACCESS_TOKEN, PRODUCT_ID, null);
    expect(fake.rpc).toHaveBeenCalledWith("product_set_sales_stop_note", {
      p_product_id: PRODUCT_ID,
    });
  });

  it("決めていない結果は誤りとして投げ、データベースの誤りはそのまま投げる", async () => {
    const unknown = fakeUserClient({ data: "unknown", error: null });
    await expect(
      setProductSalesStopNote(unknown.deps, ACCESS_TOKEN, PRODUCT_ID, null),
    ).rejects.toThrow("一言の保存の結果が正しくありません");
    const error = new Error("database");
    const failed = fakeUserClient({ data: null, error });
    await expect(
      setProductSalesStopNote(failed.deps, ACCESS_TOKEN, PRODUCT_ID, null),
    ).rejects.toBe(error);
  });
});

describe("readSalesStopNote", () => {
  it("前後の空白を除いた一言を返す", () => {
    expect(readSalesStopNote(" 次は6月ごろに販売します\u3000")).toEqual({
      ok: true,
      note: "次は6月ごろに販売します",
    });
  });

  it("空か空白だけのときは、一言なし(null)にする", () => {
    expect(readSalesStopNote("")).toEqual({ ok: true, note: null });
    expect(readSalesStopNote("  \u3000 ")).toEqual({ ok: true, note: null });
  });

  it("上限の文字数までは受け付け、超えると断る(データベースと同じく、文字の数で数える)", () => {
    expect(SALES_STOP_NOTE_MAX_LENGTH).toBe(40);
    expect(readSalesStopNote("あ".repeat(40))).toEqual({
      ok: true,
      note: "あ".repeat(40),
    });
    // 「𠮷」は、JavaScript の length では2だが、1文字と数える。
    expect(readSalesStopNote("𠮷".repeat(40))).toEqual({
      ok: true,
      note: "𠮷".repeat(40),
    });
    expect(readSalesStopNote("あ".repeat(41))).toEqual({
      ok: false,
      error: "too_long",
    });
  });

  it("改行のある一言は断る(1行の言葉にする)", () => {
    expect(readSalesStopNote("次は6月\nごろです")).toEqual({
      ok: false,
      error: "multiline",
    });
    expect(readSalesStopNote("次は6月\rごろです")).toEqual({
      ok: false,
      error: "multiline",
    });
  });
});

describe("archiveProduct、unarchiveProduct、deleteDraftProduct", () => {
  it.each(["archived", "not_published", "not_found", "not_producer"])(
    "非公開にした結果 %s をそのまま返す",
    async (data) => {
      const fake = fakeUserClient({ data, error: null });
      expect(await archiveProduct(fake.deps, ACCESS_TOKEN, PRODUCT_ID)).toBe(
        data,
      );
      expect(fake.createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
      expect(fake.rpc).toHaveBeenCalledWith("product_archive", {
        p_product_id: PRODUCT_ID,
      });
    },
  );

  it.each(["restored", "not_archived", "not_found", "not_producer"])(
    "公開に戻した結果 %s をそのまま返す",
    async (data) => {
      const fake = fakeUserClient({ data, error: null });
      expect(await unarchiveProduct(fake.deps, ACCESS_TOKEN, PRODUCT_ID)).toBe(
        data,
      );
      expect(fake.rpc).toHaveBeenCalledWith("product_unarchive", {
        p_product_id: PRODUCT_ID,
      });
    },
  );

  it.each(["deleted", "not_draft", "not_found", "not_producer"])(
    "下書きの削除の結果 %s をそのまま返す",
    async (data) => {
      const fake = fakeUserClient({ data, error: null });
      expect(
        await deleteDraftProduct(fake.deps, ACCESS_TOKEN, PRODUCT_ID),
      ).toBe(data);
      expect(fake.rpc).toHaveBeenCalledWith("product_delete_draft", {
        p_product_id: PRODUCT_ID,
      });
    },
  );

  it("決めていない結果は、誤りとして投げる", async () => {
    const fake = fakeUserClient({ data: "saved", error: null });
    await expect(
      archiveProduct(fake.deps, ACCESS_TOKEN, PRODUCT_ID),
    ).rejects.toThrow("商品を非公開にした結果が正しくありません");
    await expect(
      unarchiveProduct(fake.deps, ACCESS_TOKEN, PRODUCT_ID),
    ).rejects.toThrow("商品を公開に戻した結果が正しくありません");
    await expect(
      deleteDraftProduct(fake.deps, ACCESS_TOKEN, PRODUCT_ID),
    ).rejects.toThrow("下書きの削除の結果が正しくありません");
  });
});

describe("ローカルの Supabase での商品", () => {
  const db = createTestSupabase();
  const anon = createTestAnonClient();

  afterAll(async () => {
    await anon.removeAllChannels();
  });

  it("ログインしていない人は、商品の書き込みの関数を呼べない", async () => {
    await createProducer(db);
    const save = await anon.rpc("product_save", {
      p_no_hokkaido_okinawa: false,
      p_accepts_delivery_date: false,
      p_order_answer_required: false,
    });
    expect(save.error).toMatchObject({ code: "42501" });
  });

  it("新しく公開できるかを返す関数は、private のスキーマにあり、RPC から呼べない", async () => {
    const producer = await createProducer(db);
    const { data, error } = await anon
      .schema("private")
      .rpc("product_producer_can_publish", {
        p_producer_id: producer.producerId,
      });
    expect(data).toBeNull();
    expect(error).toMatchObject({ code: "PGRST106" });
  });
});
