import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

import type { FulfillmentMethod, ShippingFeeType, TaxRate } from "./products";

// 購入者に見せる商品の読み取り(Issue #432。商品の一覧 SCR-008、商品ページ SCR-009、森びとのページ SCR-010)。
// ログインしていない人の立場で読む(AUTH-040)。読めるのは、役割が外れていない森びとの、公開した商品だけである(FR-031、FR-163、FR-311、FR-325)。
// ログインしている人にも、同じものを見せるため、いつも、ログインしていない人の立場で読む(森びとが開いても、自分の下書きは出ない)。

type Db = SupabaseClient<Database>;

export type PublicProductDeps = {
  createPublicClient: () => Db;
};

// 購入者に示す、商品の状態(FR-034)。
// stopped: 販売停止中(森びとが販売を止めた、または、森びとが注文を受け付けられない)。soldOut: 在庫切れ。available: 今買える。
// 販売停止中で在庫も0の商品は、販売停止中にする。
export type PublicProductState = "available" | "stopped" | "soldOut";

export function publicProductState(product: {
  producerAcceptsOrders: boolean;
  salesStopped: boolean;
  stock: number;
}): PublicProductState {
  if (!product.producerAcceptsOrders || product.salesStopped) {
    return "stopped";
  }
  return product.stock === 0 ? "soldOut" : "available";
}

// 商品のカードに示す項目。
export type PublicProductSummary = {
  productId: string;
  producerId: string;
  name: string;
  price: number;
  // 在庫の数。販売停止中の商品では、示さないため null にする(議事録_2026_1221)。
  stock: number | null;
  unitLabel: string;
  // 1枚目の写真の場所。
  photoPath: string;
  state: PublicProductState;
  fulfillmentMethod: FulfillmentMethod;
  shippingFeeType: ShippingFeeType | null;
  flatShippingFee: number | null;
  regionalSize: number | null;
  regionalCool: boolean | null;
};

export type PublicProductsPage = {
  products: PublicProductSummary[];
  // 条件に合う商品の全体の件数(ページ送りに使う)。
  total: number;
};

// 商品の一覧(SCR-008)の1ページの件数。
export const PUBLIC_PRODUCTS_PAGE_SIZE = 24;
// 1回に読める件数の上限(データベースの関数と同じ)。
export const PUBLIC_PRODUCTS_LIMIT_MAX = 100;

export type PublicProductsQuery = {
  // この森びとの商品だけにする。
  producerId?: string;
  // 今買える商品だけにする。
  onlyAvailable?: boolean;
  // この商品を除く。
  excludeProductId?: string;
  // 読む件数(1〜100)と、読み飛ばす件数。
  limit: number;
  offset?: number;
};

// 購入者に見せる商品を、今買える商品を先に、販売停止中と在庫切れの商品を後ろに並べて読む。同じ組の中は、公開した日時の新しい順である。
// id の形でない値で絞ったときは、データベースに渡さずに、商品がないと返す(データベースが形の誤りを返すため)。
export async function listPublicProducts(
  deps: PublicProductDeps,
  query: PublicProductsQuery,
): Promise<PublicProductsPage> {
  const offset = checkRange(query.limit, query.offset);
  if (
    (query.producerId !== undefined && !UUID_PATTERN.test(query.producerId)) ||
    (query.excludeProductId !== undefined &&
      !UUID_PATTERN.test(query.excludeProductId))
  ) {
    return { products: [], total: 0 };
  }
  const db = deps.createPublicClient();
  return readProductsPage(
    (limit, from) =>
      db.rpc("product_list_public", {
        // 関数は、絞り込みをしないときに null を受け取る。作られた型は null を許さないため、型を合わせる。
        p_producer_id: (query.producerId ?? null) as string,
        p_only_available: query.onlyAvailable ?? false,
        p_exclude_product_id: (query.excludeProductId ?? null) as string,
        p_limit: limit,
        p_offset: from,
      }),
    query.limit,
    offset,
  );
}

export type PublicProductSearchQuery = {
  // 検索の言葉(src/lib/search-keyword.ts の readSearchKeyword で整えたもの)。
  keyword: string;
  // 読む件数(1〜100)と、読み飛ばす件数。
  limit: number;
  offset?: number;
};

// 商品を、検索の言葉で探す(SCR-064。FR-297)。探す対象は、商品の一覧に出ている商品で、言葉のすべてが、名前か説明に含まれるものを返す。
// 並ぶ順は、商品の一覧と同じである。データベースの関数が受け付けない言葉(空、50文字を超える、6つ以上の言葉)には、商品がないと返る。
export async function searchPublicProducts(
  deps: PublicProductDeps,
  query: PublicProductSearchQuery,
): Promise<PublicProductsPage> {
  const offset = checkRange(query.limit, query.offset);
  const db = deps.createPublicClient();
  return readProductsPage(
    (limit, from) =>
      db.rpc("product_search_public", {
        p_keyword: query.keyword,
        p_limit: limit,
        p_offset: from,
      }),
    query.limit,
    offset,
  );
}

// 読む件数と読み飛ばす件数を確かめ、読み飛ばす件数を返す。
function checkRange(limit: number, offset = 0): number {
  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > PUBLIC_PRODUCTS_LIMIT_MAX
  ) {
    throw new Error(`読む件数が正しくありません: ${limit}`);
  }
  if (!Number.isSafeInteger(offset) || offset < 0) {
    throw new Error(`読み飛ばす件数が正しくありません: ${offset}`);
  }
  return offset;
}

type PublicProductRow =
  Database["public"]["Functions"]["product_list_public"]["Returns"][number];

// 商品のカードの項目を作るのに使う、行の列。商品の一覧、検索、トップページのセクション(Issue #436)の関数が、同じ列を返す。
export type PublicProductCardRow = Pick<
  PublicProductRow,
  | "id"
  | "producer_id"
  | "name"
  | "price"
  | "stock"
  | "unit_label"
  | "photo_path"
  | "fulfillment_method"
  | "shipping_fee_type"
  | "flat_shipping_fee"
  | "regional_size"
  | "regional_cool"
  | "sales_stopped"
  | "producer_accepts_orders"
>;

// データベースの関数が返した商品の行を、カードの項目にする。商品の状態(FR-034)と、販売停止中の商品の在庫を示さない決まりを、
// 1か所で決めるため、商品を並べる読み取りは、どれも、これを通す。
export function toPublicProductSummary(
  row: PublicProductCardRow,
): PublicProductSummary {
  const state = publicProductState({
    producerAcceptsOrders: row.producer_accepts_orders,
    salesStopped: row.sales_stopped,
    stock: row.stock,
  });
  return {
    productId: row.id,
    producerId: row.producer_id,
    name: row.name,
    price: row.price,
    stock: state === "stopped" ? null : row.stock,
    unitLabel: row.unit_label,
    photoPath: row.photo_path,
    state,
    fulfillmentMethod: toFulfillmentMethod(row.fulfillment_method),
    shippingFeeType: toShippingFeeType(row.shipping_fee_type),
    flatShippingFee: row.flat_shipping_fee,
    regionalSize: row.regional_size,
    regionalCool: row.regional_cool,
  };
}

// 一覧の関数と検索の関数の結果(同じ形の行)を、カードの項目と全体の件数にする。
async function readProductsPage(
  read: (
    limit: number,
    from: number,
  ) => PromiseLike<{ data: PublicProductRow[] | null; error: unknown }>,
  limit: number,
  offset: number,
): Promise<PublicProductsPage> {
  const { data, error } = await read(limit, offset);
  if (error || data === null) {
    throw error ?? new Error("商品を読めませんでした");
  }
  if (data.length === 0 && offset > 0) {
    // 読み飛ばす件数が全体に届くと、行がなく、全体の件数も返らない。最初の1件を読み直して、全体の件数を得る(画面が、最後のページを開き直す)。
    const first = await read(1, 0);
    if (first.error || first.data === null) {
      throw first.error ?? new Error("商品を読めませんでした");
    }
    return { products: [], total: first.data[0]?.total_count ?? 0 };
  }
  return {
    products: data.map(toPublicProductSummary),
    total: data[0]?.total_count ?? 0,
  };
}

// 商品ページ(SCR-009)に示す項目。
export type PublicProduct = PublicProductSummary & {
  description: string;
  // 商品の表示(食品や化粧品に必要な表示。FR-023)。ないときは null。
  labeling: string | null;
  // 写真の場所(1枚から8枚。FR-328)。
  photoPaths: string[];
  taxRate: TaxRate;
  // 1回の注文で買える数量の上限(FR-025)。入れていない商品は null(在庫の数まで買える)。
  maxQuantity: number | null;
  // まとめて買うと送料無料になる数(FR-346)。使わない商品は null。
  freeShippingMinQuantity: number | null;
  // 「北海道と沖縄には送らない」(FR-283)。
  noHokkaidoOkinawa: boolean;
  // 引渡時期(注文から何日以内に発送するか。FR-281)。発送する商品だけ。
  deliveryDays: number | null;
  // 店で受け取る商品の、受け取る場所と、キャンセル料の率(FR-315、FR-318)。
  pickupPlace: string | null;
  cancellationFeePercent: number | null;
  // 購入者の都合の返品を受けるか(FR-319)。
  acceptsBuyerReturns: boolean;
  // 森びとの一言(FR-326)。森びとが販売を止めたことだけで販売停止中になっている商品にだけ入れる(FR-327)。
  // 森びとが注文を受け付けられないときと、販売中の商品では、一言があっても null にする。
  salesStopNote: string | null;
};

const PUBLIC_PRODUCT_COLUMNS =
  "id, producer_id, name, description, price, stock, unit_label, labeling, photo_paths, tax_rate, max_quantity, fulfillment_method, shipping_fee_type, flat_shipping_fee, free_shipping_min_quantity, regional_size, regional_cool, no_hokkaido_okinawa, delivery_days, pickup_place, cancellation_fee_percent, accepts_buyer_returns, sales_stopped, sales_stop_note";

// 購入者に見せる商品を1つ読む。読めないとき(記録にない、下書き、森びとが非公開にした商品、役割が外れた森びとの商品、id の形でない値)は、null を返す。
export async function getPublicProduct(
  deps: PublicProductDeps,
  productId: string,
): Promise<PublicProduct | null> {
  if (!UUID_PATTERN.test(productId)) {
    return null;
  }
  const db = deps.createPublicClient();
  const { data, error } = await db
    .from("products")
    .select(PUBLIC_PRODUCT_COLUMNS)
    .eq("id", productId)
    .eq("status", "published")
    // 管理者が公開停止にした商品は、行ごとの決まりでも返らない(FR-178)。ここでも外す。
    .is("hidden_at", null)
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (data === null) {
    return null;
  }
  return toPublicProduct(db, data);
}

type PublicProductPageRow = Pick<
  Database["public"]["Tables"]["products"]["Row"],
  | "id"
  | "producer_id"
  | "name"
  | "description"
  | "price"
  | "stock"
  | "unit_label"
  | "labeling"
  | "photo_paths"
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
  | "pickup_place"
  | "cancellation_fee_percent"
  | "accepts_buyer_returns"
  | "sales_stopped"
  | "sales_stop_note"
>;

// 商品の行を、商品ページ(SCR-009)に示す項目にする。購入者に見せる読み取りと、管理者が内容を確かめる読み取り(SCR-049)で、
// 同じ項目と同じ状態(FR-034)を示すため、どちらも、これを通す。
async function toPublicProduct(
  db: Pick<Db, "rpc">,
  data: PublicProductPageRow,
): Promise<PublicProduct> {
  const accepts = await db.rpc("producer_accepts_orders", {
    p_producer_id: data.producer_id,
  });
  if (accepts.error) {
    throw accepts.error;
  }
  // 公開した商品は、表の決まり(products_published_check)で、これらの項目を必ず持つ。持たない行は、誤りにする。
  if (
    data.name === null ||
    data.description === null ||
    data.price === null ||
    data.stock === null ||
    data.accepts_buyer_returns === null ||
    data.photo_paths.length === 0
  ) {
    throw new Error(`公開した商品の項目が欠けています: ${data.id}`);
  }
  const state = publicProductState({
    producerAcceptsOrders: accepts.data,
    salesStopped: data.sales_stopped,
    stock: data.stock,
  });
  return {
    productId: data.id,
    producerId: data.producer_id,
    name: data.name,
    description: data.description,
    price: data.price,
    stock: state === "stopped" ? null : data.stock,
    unitLabel: data.unit_label,
    labeling: data.labeling,
    photoPath: data.photo_paths[0],
    photoPaths: data.photo_paths,
    state,
    taxRate: toTaxRate(data.tax_rate),
    maxQuantity: data.max_quantity,
    freeShippingMinQuantity: data.free_shipping_min_quantity,
    fulfillmentMethod: toFulfillmentMethod(data.fulfillment_method),
    shippingFeeType: toShippingFeeType(data.shipping_fee_type),
    flatShippingFee: data.flat_shipping_fee,
    regionalSize: data.regional_size,
    regionalCool: data.regional_cool,
    noHokkaidoOkinawa: data.no_hokkaido_okinawa,
    deliveryDays: data.delivery_days,
    pickupPlace: data.pickup_place,
    cancellationFeePercent: data.cancellation_fee_percent,
    acceptsBuyerReturns: data.accepts_buyer_returns,
    salesStopNote:
      accepts.data && data.sales_stopped ? data.sales_stop_note : null,
  };
}

// 管理者が、商品を1つ読む(SCR-049)。管理者が公開停止にした商品と、森びとが非公開にした商品も読める(公開停止の理由になった内容と、森びとが修正した内容を、
// お客さんと同じ表示で確かめるため)。下書きは読めない。その人のログインの状態で読む(AUTH-040)。行ごとの決まり
// (products_select_admin)が、ログインを終えた管理者にだけ返す。読めないとき(記録にない、下書き、管理者でない、id の形でない値)は、null を返す。
export type AdminProduct = {
  product: PublicProduct;
  // 公開(published)か、森びとが非公開にしている(archived)か。
  status: "published" | "archived";
  // 管理者が公開停止にした日時(FR-177)。公開停止にしていないときは null。
  hiddenAt: string | null;
  updatedAt: string;
};

const ADMIN_PRODUCT_COLUMNS =
  "id, producer_id, name, description, price, stock, unit_label, labeling, photo_paths, tax_rate, max_quantity, fulfillment_method, shipping_fee_type, flat_shipping_fee, free_shipping_min_quantity, regional_size, regional_cool, no_hokkaido_okinawa, delivery_days, pickup_place, cancellation_fee_percent, accepts_buyer_returns, sales_stopped, sales_stop_note, status, hidden_at, updated_at";

export async function getAdminProduct(
  deps: { createUserClient: (accessToken: string) => Db },
  accessToken: string,
  productId: string,
): Promise<AdminProduct | null> {
  if (!UUID_PATTERN.test(productId)) {
    return null;
  }
  const db = deps.createUserClient(accessToken);
  const { data, error } = await db
    .from("products")
    .select(ADMIN_PRODUCT_COLUMNS)
    .eq("id", productId)
    .in("status", ["published", "archived"])
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (data === null) {
    return null;
  }
  return {
    product: await toPublicProduct(db, data),
    status: data.status === "archived" ? "archived" : "published",
    hiddenAt: data.hidden_at,
    updatedAt: data.updated_at,
  };
}

function toFulfillmentMethod(value: string | null): FulfillmentMethod {
  if (value === "shipping" || value === "pickup") {
    return value;
  }
  throw new Error(`受け渡しの方法が正しくありません: ${value}`);
}

function toShippingFeeType(value: string | null): ShippingFeeType | null {
  if (
    value === null ||
    value === "free" ||
    value === "flat" ||
    value === "regional"
  ) {
    return value;
  }
  throw new Error(`送料の決め方が正しくありません: ${value}`);
}

function toTaxRate(value: string | null): TaxRate {
  if (value === "standard" || value === "reduced" || value === "exempt") {
    return value;
  }
  throw new Error(`消費税の税率が正しくありません: ${value}`);
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
