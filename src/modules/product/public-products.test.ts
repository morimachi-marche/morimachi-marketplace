import { describe, expect, it, vi } from "vitest";

import {
  createProducer,
  removeProducerRole,
  setStripeAccountState,
} from "../../../tests/support/producer-fixtures";
import { createProduct } from "../../../tests/support/product-fixtures";
import {
  createTestAnonClient,
  createTestSupabase,
} from "../../../tests/support/supabase";
import {
  getAdminProduct,
  getPublicProduct,
  listPublicProducts,
  type PublicProductDeps,
  publicProductState,
  searchPublicProducts,
} from "./public-products";

// 購入者に見せる商品の読み取り(Issue #432)。
// 状態の決め方、在庫と一言を出すかどうか、読み取りの引数は、データベースを置き換えて確かめる。
// データベースが返す行(公開した商品だけ、今買える商品が先)は、pgTAP のテスト(supabase/tests/database/products_public.test.sql)で
// 確かめている。ログインしていない人の立場で、実際に同じ結果になることは、ローカルの Supabase で確かめる。

const PRODUCT_ID = "40000000-0000-4000-8000-000000000001";
const PRODUCER_ID = "30000000-0000-4000-8000-000000000001";

describe("publicProductState(FR-034)", () => {
  it("森びとが注文を受け付けられ、販売を止めておらず、在庫があれば、今買える", () => {
    expect(
      publicProductState({
        producerAcceptsOrders: true,
        salesStopped: false,
        stock: 1,
      }),
    ).toBe("available");
  });

  it("森びとが販売を止めた商品と、注文を受け付けられない森びとの商品は、販売停止中", () => {
    expect(
      publicProductState({
        producerAcceptsOrders: true,
        salesStopped: true,
        stock: 1,
      }),
    ).toBe("stopped");
    expect(
      publicProductState({
        producerAcceptsOrders: false,
        salesStopped: false,
        stock: 1,
      }),
    ).toBe("stopped");
  });

  it("それ以外で在庫が0の商品は、在庫切れ", () => {
    expect(
      publicProductState({
        producerAcceptsOrders: true,
        salesStopped: false,
        stock: 0,
      }),
    ).toBe("soldOut");
  });

  it("販売停止中で在庫も0の商品は、販売停止中", () => {
    expect(
      publicProductState({
        producerAcceptsOrders: true,
        salesStopped: true,
        stock: 0,
      }),
    ).toBe("stopped");
    expect(
      publicProductState({
        producerAcceptsOrders: false,
        salesStopped: false,
        stock: 0,
      }),
    ).toBe("stopped");
  });
});

type Result = { data: unknown; error: unknown };

const listRow = {
  id: PRODUCT_ID,
  producer_id: PRODUCER_ID,
  name: "りんご 5kg",
  price: 3000,
  stock: 4,
  unit_label: "箱",
  photo_path: `${PRODUCER_ID}/50000000-0000-4000-8000-000000000001.jpg`,
  fulfillment_method: "shipping",
  shipping_fee_type: "regional",
  flat_shipping_fee: null,
  regional_size: 80,
  regional_cool: false,
  sales_stopped: false,
  producer_accepts_orders: true,
  published_at: "2026-12-23T00:00:00+00:00",
  total_count: 7,
};

function fakeListClient(...results: Result[]) {
  const rpc = vi.fn(async () => results.shift() ?? { data: [], error: null });
  const deps = {
    createPublicClient: () => ({ rpc }),
  } as unknown as PublicProductDeps;
  return { deps, rpc };
}

describe("listPublicProducts", () => {
  it("絞り込みと、読む件数を、データベースの関数に渡す", async () => {
    const fake = fakeListClient({ data: [listRow], error: null });
    const page = await listPublicProducts(fake.deps, {
      producerId: PRODUCER_ID,
      onlyAvailable: true,
      excludeProductId: PRODUCT_ID,
      limit: 4,
      offset: 8,
    });
    expect(fake.rpc).toHaveBeenCalledWith("product_list_public", {
      p_producer_id: PRODUCER_ID,
      p_only_available: true,
      p_exclude_product_id: PRODUCT_ID,
      p_limit: 4,
      p_offset: 8,
    });
    expect(page.total).toBe(7);
    expect(page.products).toEqual([
      {
        productId: PRODUCT_ID,
        producerId: PRODUCER_ID,
        name: "りんご 5kg",
        price: 3000,
        stock: 4,
        unitLabel: "箱",
        photoPath: listRow.photo_path,
        state: "available",
        fulfillmentMethod: "shipping",
        shippingFeeType: "regional",
        flatShippingFee: null,
        regionalSize: 80,
        regionalCool: false,
      },
    ]);
  });

  it("絞り込みをしないときは、空の値を渡す", async () => {
    const fake = fakeListClient({ data: [], error: null });
    expect(await listPublicProducts(fake.deps, { limit: 24 })).toEqual({
      products: [],
      total: 0,
    });
    expect(fake.rpc).toHaveBeenCalledWith("product_list_public", {
      p_producer_id: null,
      p_only_available: false,
      p_exclude_product_id: null,
      p_limit: 24,
      p_offset: 0,
    });
  });

  it("販売停止中の商品は、在庫の数を返さない。在庫切れの商品は、0を返す", async () => {
    const fake = fakeListClient({
      data: [
        { ...listRow, sales_stopped: true },
        { ...listRow, producer_accepts_orders: false },
        { ...listRow, stock: 0 },
      ],
      error: null,
    });
    const { products } = await listPublicProducts(fake.deps, { limit: 24 });
    expect(products.map(({ state, stock }) => ({ state, stock }))).toEqual([
      { state: "stopped", stock: null },
      { state: "stopped", stock: null },
      { state: "soldOut", stock: 0 },
    ]);
  });

  it("読み飛ばす件数が全体に届いたときは、最初の1件を読み直して、全体の件数を返す", async () => {
    const fake = fakeListClient(
      { data: [], error: null },
      { data: [listRow], error: null },
    );
    expect(
      await listPublicProducts(fake.deps, { limit: 24, offset: 48 }),
    ).toEqual({ products: [], total: 7 });
    expect(fake.rpc).toHaveBeenCalledTimes(2);
    expect(fake.rpc).toHaveBeenLastCalledWith(
      "product_list_public",
      expect.objectContaining({ p_limit: 1, p_offset: 0 }),
    );
  });

  it("id の形でない値で絞ったときは、データベースを呼ばずに、商品がないと返す", async () => {
    const fake = fakeListClient();
    expect(
      await listPublicProducts(fake.deps, { producerId: "x", limit: 24 }),
    ).toEqual({ products: [], total: 0 });
    expect(
      await listPublicProducts(fake.deps, { excludeProductId: "x", limit: 24 }),
    ).toEqual({ products: [], total: 0 });
    expect(fake.rpc).not.toHaveBeenCalled();
  });

  it("読む件数と読み飛ばす件数が範囲の外のときは、誤りにする", async () => {
    const fake = fakeListClient();
    for (const limit of [0, 101, 1.5, Number.NaN]) {
      await expect(listPublicProducts(fake.deps, { limit })).rejects.toThrow(
        "読む件数",
      );
    }
    for (const offset of [-1, 0.5]) {
      await expect(
        listPublicProducts(fake.deps, { limit: 24, offset }),
      ).rejects.toThrow("読み飛ばす件数");
    }
    expect(fake.rpc).not.toHaveBeenCalled();
  });

  it("データベースの誤りは、そのまま投げる", async () => {
    const fake = fakeListClient({ data: null, error: new Error("失敗") });
    await expect(listPublicProducts(fake.deps, { limit: 24 })).rejects.toThrow(
      "失敗",
    );
  });
});

const productRow = {
  id: PRODUCT_ID,
  producer_id: PRODUCER_ID,
  name: "おにぎりの詰め合わせ",
  description: "注文を受けてから握ります。",
  price: 300,
  stock: 20,
  unit_label: "個",
  labeling: "原材料: 米、梅",
  photo_paths: [
    `${PRODUCER_ID}/50000000-0000-4000-8000-000000000001.jpg`,
    `${PRODUCER_ID}/50000000-0000-4000-8000-000000000002.jpg`,
  ],
  tax_rate: "reduced",
  max_quantity: 10,
  free_shipping_min_quantity: null,
  fulfillment_method: "pickup",
  shipping_fee_type: null,
  flat_shipping_fee: null,
  regional_size: null,
  regional_cool: null,
  no_hokkaido_okinawa: false,
  delivery_days: null,
  pickup_place: "森町森1-1 おにぎり屋",
  cancellation_fee_percent: 20,
  accepts_buyer_returns: false,
  sales_stopped: false,
  sales_stop_note: null as string | null,
};

function fakeProductClient(row: Result, accepts: Result) {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    is: vi.fn(() => query),
    in: vi.fn(() => query),
    maybeSingle: vi.fn(async () => row),
  };
  const from = vi.fn(() => query);
  const rpc = vi.fn(async () => accepts);
  const deps = {
    createPublicClient: () => ({ from, rpc }),
  } as unknown as PublicProductDeps;
  return { deps, from, query, rpc };
}

describe("searchPublicProducts(FR-297)", () => {
  it("検索の言葉と、読む件数を、検索の関数に渡し、一覧と同じ形で返す", async () => {
    const fake = fakeListClient({ data: [listRow], error: null });
    const page = await searchPublicProducts(fake.deps, {
      keyword: "りんご 5kg",
      limit: 24,
      offset: 24,
    });
    expect(fake.rpc).toHaveBeenCalledTimes(1);
    expect(fake.rpc).toHaveBeenCalledWith("product_search_public", {
      p_keyword: "りんご 5kg",
      p_limit: 24,
      p_offset: 24,
    });
    expect(page.total).toBe(7);
    expect(page.products).toEqual([
      {
        productId: PRODUCT_ID,
        producerId: PRODUCER_ID,
        name: "りんご 5kg",
        price: 3000,
        stock: 4,
        unitLabel: "箱",
        photoPath: listRow.photo_path,
        state: "available",
        fulfillmentMethod: "shipping",
        shippingFeeType: "regional",
        flatShippingFee: null,
        regionalSize: 80,
        regionalCool: false,
      },
    ]);
  });

  it("見つからないときは、0件と返す。読み飛ばす件数を渡さないときは、最初から読む", async () => {
    const fake = fakeListClient({ data: [], error: null });
    expect(
      await searchPublicProducts(fake.deps, { keyword: "ぶどう", limit: 24 }),
    ).toEqual({ products: [], total: 0 });
    expect(fake.rpc).toHaveBeenCalledTimes(1);
    expect(fake.rpc).toHaveBeenCalledWith("product_search_public", {
      p_keyword: "ぶどう",
      p_limit: 24,
      p_offset: 0,
    });
  });

  it("読み飛ばす件数が全体に届いたときは、同じ言葉で最初の1件を読み直して、全体の件数を返す", async () => {
    const fake = fakeListClient(
      { data: [], error: null },
      { data: [{ ...listRow, total_count: 3 }], error: null },
    );
    expect(
      await searchPublicProducts(fake.deps, {
        keyword: "りんご",
        limit: 24,
        offset: 24,
      }),
    ).toEqual({ products: [], total: 3 });
    expect(fake.rpc).toHaveBeenLastCalledWith("product_search_public", {
      p_keyword: "りんご",
      p_limit: 1,
      p_offset: 0,
    });
  });

  it("読む件数と読み飛ばす件数が範囲の外のときは、誤りにする", async () => {
    const fake = fakeListClient();
    for (const limit of [0, 101, 1.5, Number.NaN]) {
      await expect(
        searchPublicProducts(fake.deps, { keyword: "りんご", limit }),
      ).rejects.toThrow("読む件数が正しくありません");
    }
    for (const offset of [-1, 0.5]) {
      await expect(
        searchPublicProducts(fake.deps, {
          keyword: "りんご",
          limit: 24,
          offset,
        }),
      ).rejects.toThrow("読み飛ばす件数が正しくありません");
    }
    expect(fake.rpc).not.toHaveBeenCalled();
  });

  it("データベースの誤りは、そのまま投げる", async () => {
    const error = new Error("データベースにつなげません");
    await expect(
      searchPublicProducts(fakeListClient({ data: null, error }).deps, {
        keyword: "りんご",
        limit: 24,
      }),
    ).rejects.toBe(error);
    await expect(
      searchPublicProducts(
        fakeListClient({ data: [], error: null }, { data: null, error }).deps,
        { keyword: "りんご", limit: 24, offset: 24 },
      ),
    ).rejects.toBe(error);
  });
});

describe("getPublicProduct", () => {
  it("公開した商品だけを、id で読む", async () => {
    const fake = fakeProductClient(
      { data: productRow, error: null },
      { data: true, error: null },
    );
    const product = await getPublicProduct(fake.deps, PRODUCT_ID);
    expect(fake.from).toHaveBeenCalledWith("products");
    expect(fake.query.eq).toHaveBeenCalledWith("id", PRODUCT_ID);
    expect(fake.query.eq).toHaveBeenCalledWith("status", "published");
    // 管理者が公開停止にした商品は、読まない(FR-178)。
    expect(fake.query.is).toHaveBeenCalledWith("hidden_at", null);
    expect(fake.rpc).toHaveBeenCalledWith("producer_accepts_orders", {
      p_producer_id: PRODUCER_ID,
    });
    expect(product).toEqual({
      productId: PRODUCT_ID,
      producerId: PRODUCER_ID,
      name: "おにぎりの詰め合わせ",
      description: "注文を受けてから握ります。",
      price: 300,
      stock: 20,
      unitLabel: "個",
      labeling: "原材料: 米、梅",
      photoPath: productRow.photo_paths[0],
      photoPaths: productRow.photo_paths,
      state: "available",
      taxRate: "reduced",
      maxQuantity: 10,
      freeShippingMinQuantity: null,
      fulfillmentMethod: "pickup",
      shippingFeeType: null,
      flatShippingFee: null,
      regionalSize: null,
      regionalCool: null,
      noHokkaidoOkinawa: false,
      deliveryDays: null,
      pickupPlace: "森町森1-1 おにぎり屋",
      cancellationFeePercent: 20,
      acceptsBuyerReturns: false,
      salesStopNote: null,
    });
  });

  it("森びとが販売を止めたことだけで販売停止中の商品は、一言を返し、在庫の数を返さない(FR-327)", async () => {
    const fake = fakeProductClient(
      {
        data: {
          ...productRow,
          sales_stopped: true,
          sales_stop_note: "次は6月ごろに販売します",
        },
        error: null,
      },
      { data: true, error: null },
    );
    expect(await getPublicProduct(fake.deps, PRODUCT_ID)).toMatchObject({
      state: "stopped",
      stock: null,
      salesStopNote: "次は6月ごろに販売します",
    });
  });

  it("森びとが注文を受け付けられないときは、販売を止めた商品でも、一言を返さない(FR-327)", async () => {
    const fake = fakeProductClient(
      {
        data: {
          ...productRow,
          sales_stopped: true,
          sales_stop_note: "次は6月ごろに販売します",
        },
        error: null,
      },
      { data: false, error: null },
    );
    expect(await getPublicProduct(fake.deps, PRODUCT_ID)).toMatchObject({
      state: "stopped",
      stock: null,
      salesStopNote: null,
    });
  });

  it("販売を再開した商品は、残っている一言を返さない(FR-326)", async () => {
    const fake = fakeProductClient(
      {
        data: { ...productRow, sales_stop_note: "次は6月ごろに販売します" },
        error: null,
      },
      { data: true, error: null },
    );
    expect(await getPublicProduct(fake.deps, PRODUCT_ID)).toMatchObject({
      state: "available",
      salesStopNote: null,
    });
  });

  it("読めない商品には、null を返し、森びとの状態を読まない", async () => {
    const fake = fakeProductClient(
      { data: null, error: null },
      { data: true, error: null },
    );
    expect(await getPublicProduct(fake.deps, PRODUCT_ID)).toBeNull();
    expect(fake.rpc).not.toHaveBeenCalled();
  });

  it("id の形でない値は、データベースを呼ばずに null を返す", async () => {
    const fake = fakeProductClient(
      { data: productRow, error: null },
      { data: true, error: null },
    );
    expect(await getPublicProduct(fake.deps, "not-a-uuid")).toBeNull();
    expect(fake.from).not.toHaveBeenCalled();
  });

  it("数量の上限のない商品と、送料無料になる数を持つ商品を読む(FR-025、FR-346)", async () => {
    const fake = fakeProductClient(
      {
        data: {
          ...productRow,
          max_quantity: null,
          fulfillment_method: "shipping",
          shipping_fee_type: "flat",
          flat_shipping_fee: 800,
          free_shipping_min_quantity: 3,
          delivery_days: 3,
          pickup_place: null,
          cancellation_fee_percent: null,
        },
        error: null,
      },
      { data: true, error: null },
    );
    expect(await getPublicProduct(fake.deps, PRODUCT_ID)).toMatchObject({
      maxQuantity: null,
      freeShippingMinQuantity: 3,
    });
  });

  it("公開した商品の項目が欠けているときは、誤りにする", async () => {
    for (const broken of [
      { ...productRow, name: null },
      { ...productRow, price: null },
      { ...productRow, photo_paths: [] },
      { ...productRow, fulfillment_method: null },
    ]) {
      const fake = fakeProductClient(
        { data: broken, error: null },
        { data: true, error: null },
      );
      await expect(getPublicProduct(fake.deps, PRODUCT_ID)).rejects.toThrow();
    }
  });

  it("データベースの誤りは、そのまま投げる", async () => {
    const failedRead = fakeProductClient(
      { data: null, error: new Error("読めない") },
      { data: true, error: null },
    );
    await expect(getPublicProduct(failedRead.deps, PRODUCT_ID)).rejects.toThrow(
      "読めない",
    );
    const failedState = fakeProductClient(
      { data: productRow, error: null },
      { data: null, error: new Error("状態を読めない") },
    );
    await expect(
      getPublicProduct(failedState.deps, PRODUCT_ID),
    ).rejects.toThrow("状態を読めない");
  });
});

describe("getAdminProduct(SCR-049)", () => {
  const ACCESS_TOKEN = "access-token";
  const adminRow = {
    ...productRow,
    status: "published",
    hidden_at: "2026-12-27T01:00:00Z" as string | null,
    updated_at: "2026-12-27T02:00:00Z",
  };

  function fakeAdminClient(row: Result, accepts: Result) {
    const query = {
      select: vi.fn(() => query),
      eq: vi.fn(() => query),
      in: vi.fn(() => query),
      maybeSingle: vi.fn(async () => row),
    };
    const from = vi.fn(() => query);
    const rpc = vi.fn(async () => accepts);
    const createUserClient = vi.fn(() => ({ from, rpc }));
    const deps = { createUserClient } as unknown as Parameters<
      typeof getAdminProduct
    >[0];
    return { deps, createUserClient, from, query, rpc };
  }

  it("その人のログインの状態で、公開した商品と、森びとが非公開にした商品を読み、公開停止の商品も、お客さんと同じ項目で返す", async () => {
    const fake = fakeAdminClient(
      { data: adminRow, error: null },
      { data: true, error: null },
    );
    const found = await getAdminProduct(fake.deps, ACCESS_TOKEN, PRODUCT_ID);
    expect(fake.createUserClient).toHaveBeenCalledWith(ACCESS_TOKEN);
    expect(fake.from).toHaveBeenCalledWith("products");
    expect(fake.query.eq).toHaveBeenCalledWith("id", PRODUCT_ID);
    // 下書きは読まない。公開停止にした日時では、絞らない。
    expect(fake.query.in).toHaveBeenCalledWith("status", [
      "published",
      "archived",
    ]);
    expect(fake.rpc).toHaveBeenCalledWith("producer_accepts_orders", {
      p_producer_id: PRODUCER_ID,
    });
    expect(found).toMatchObject({
      status: "published",
      hiddenAt: "2026-12-27T01:00:00Z",
      updatedAt: "2026-12-27T02:00:00Z",
      product: {
        productId: PRODUCT_ID,
        producerId: PRODUCER_ID,
        name: "おにぎりの詰め合わせ",
        state: "available",
        stock: 20,
        photoPaths: productRow.photo_paths,
      },
    });
  });

  it("森びとが非公開にした商品と、公開停止でない商品も返す", async () => {
    const fake = fakeAdminClient(
      {
        data: {
          ...adminRow,
          status: "archived",
          hidden_at: null,
          sales_stopped: true,
        },
        error: null,
      },
      { data: true, error: null },
    );
    expect(
      await getAdminProduct(fake.deps, ACCESS_TOKEN, PRODUCT_ID),
    ).toMatchObject({
      status: "archived",
      hiddenAt: null,
      product: { state: "stopped" },
    });
  });

  it("読めない商品(記録にない、下書き、管理者でない)には、null を返す", async () => {
    const fake = fakeAdminClient(
      { data: null, error: null },
      { data: true, error: null },
    );
    expect(
      await getAdminProduct(fake.deps, ACCESS_TOKEN, PRODUCT_ID),
    ).toBeNull();
    expect(fake.rpc).not.toHaveBeenCalled();
  });

  it("id の形でない値は、データベースを呼ばずに null を返す", async () => {
    const fake = fakeAdminClient(
      { data: adminRow, error: null },
      { data: true, error: null },
    );
    expect(await getAdminProduct(fake.deps, ACCESS_TOKEN, "x")).toBeNull();
    expect(fake.createUserClient).not.toHaveBeenCalled();
  });

  it("データベースの誤りは、そのまま投げる", async () => {
    const fake = fakeAdminClient(
      { data: null, error: new Error("読めない") },
      { data: true, error: null },
    );
    await expect(
      getAdminProduct(fake.deps, ACCESS_TOKEN, PRODUCT_ID),
    ).rejects.toThrow("読めない");
  });
});

describe("ローカルの Supabase での、購入者に見せる商品", () => {
  const db = createTestSupabase();
  const deps: PublicProductDeps = {
    createPublicClient: () =>
      createTestAnonClient() as ReturnType<
        PublicProductDeps["createPublicClient"]
      >,
  };
  const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3600_000);

  it("ログインしていない人は、役割が外れていない森びとの公開した商品だけを、今買える商品を先に読む", async () => {
    const accepting = await createProducer(db);
    await setStripeAccountState(accepting.producerId, {
      requirementsDue: false,
      requirementsDeadline: null,
      paymentsEnabled: true,
    });
    const notAccepting = await createProducer(db);
    const removed = await createProducer(db);
    const add = (
      producerId: string,
      name: string,
      options: Partial<Parameters<typeof createProduct>[1]> = {},
    ) => createProduct(producerId, { name, status: "published", ...options });
    const older = await add(accepting.producerId, "買える(古い)", {
      publishedAt: hoursAgo(24),
    });
    const stopped = await add(accepting.producerId, "販売を止めた", {
      salesStopped: true,
      salesStopNote: "次は6月ごろに販売します",
      publishedAt: hoursAgo(2),
    });
    await add(accepting.producerId, "在庫が0", {
      stock: 0,
      publishedAt: hoursAgo(3),
    });
    const draft = await add(accepting.producerId, "下書き", {
      status: "draft",
    });
    const archived = await add(accepting.producerId, "非公開", {
      status: "archived",
    });
    const newer = await add(accepting.producerId, "買える(新しい)", {
      publishedAt: hoursAgo(1),
    });
    const unpaid = await add(
      notAccepting.producerId,
      "受け付けられない森びとの商品",
      { publishedAt: hoursAgo(4) },
    );
    const gone = await add(removed.producerId, "役割が外れた森びとの商品");
    await removeProducerRole(removed.producerId);

    // ほかのテストの商品が混ざらないよう、森びとを指定して読む。
    const page = await listPublicProducts(deps, {
      producerId: accepting.producerId,
      limit: 100,
    });
    expect(
      page.products.map(({ name, state, stock }) => ({ name, state, stock })),
    ).toEqual([
      { name: "買える(新しい)", state: "available", stock: 5 },
      { name: "買える(古い)", state: "available", stock: 5 },
      { name: "販売を止めた", state: "stopped", stock: null },
      { name: "在庫が0", state: "soldOut", stock: 0 },
    ]);
    expect(page.total).toBe(4);

    const available = await listPublicProducts(deps, {
      producerId: accepting.producerId,
      onlyAvailable: true,
      excludeProductId: newer,
      limit: 100,
    });
    expect(available.products.map((product) => product.productId)).toEqual([
      older,
    ]);

    const beyond = await listPublicProducts(deps, {
      producerId: accepting.producerId,
      limit: 2,
      offset: 10,
    });
    expect(beyond).toEqual({ products: [], total: 4 });

    const others = await listPublicProducts(deps, {
      producerId: notAccepting.producerId,
      limit: 100,
    });
    expect(
      others.products.map(({ productId, state }) => ({ productId, state })),
    ).toEqual([{ productId: unpaid, state: "stopped" }]);
    expect(
      await listPublicProducts(deps, {
        producerId: removed.producerId,
        limit: 100,
      }),
    ).toEqual({ products: [], total: 0 });

    expect(await getPublicProduct(deps, newer)).toMatchObject({
      state: "available",
      stock: 5,
      salesStopNote: null,
    });
    expect(await getPublicProduct(deps, stopped)).toMatchObject({
      state: "stopped",
      stock: null,
      salesStopNote: "次は6月ごろに販売します",
    });
    expect(await getPublicProduct(deps, unpaid)).toMatchObject({
      state: "stopped",
      salesStopNote: null,
    });
    for (const hidden of [draft, archived, gone]) {
      expect(await getPublicProduct(deps, hidden)).toBeNull();
    }
  });

  it("ログインしていない人は、管理者が公開停止にした商品を、一覧でも、検索でも、商品ページでも読めない(FR-178)", async () => {
    // ほかのテストの商品と重ならない言葉にする。
    const word = `公開停止${Date.now().toString(36)}`;
    const producer = await createProducer(db);
    await setStripeAccountState(producer.producerId, {
      requirementsDue: false,
      requirementsDeadline: null,
      paymentsEnabled: true,
    });
    const shown = await createProduct(producer.producerId, {
      name: `${word} 出ている商品`,
      status: "published",
    });
    const hiddenByAdmin = await createProduct(producer.producerId, {
      name: `${word} 公開停止にした商品`,
      status: "published",
      hiddenAt: new Date(),
    });

    const listed = await listPublicProducts(deps, {
      producerId: producer.producerId,
      limit: 100,
    });
    expect(listed.products.map(({ productId }) => productId)).toEqual([shown]);
    expect(listed.total).toBe(1);
    const searched = await searchPublicProducts(deps, {
      keyword: word,
      limit: 100,
      offset: 0,
    });
    expect(searched.products.map(({ productId }) => productId)).toEqual([
      shown,
    ]);
    expect(await getPublicProduct(deps, shown)).not.toBeNull();
    expect(await getPublicProduct(deps, hiddenByAdmin)).toBeNull();
    // 行ごとの決まりも、公開停止の商品の行を返さない(アプリの絞り込みに頼らない)。
    const direct = await createTestAnonClient()
      .from("products")
      .select("id")
      .in("id", [shown, hiddenByAdmin]);
    expect(direct.error).toBeNull();
    expect(direct.data).toEqual([{ id: shown }]);
  });

  it("ログインしていない人は、商品の一覧に出ている商品だけを、名前と説明の言葉で検索できる(FR-297)", async () => {
    // ほかのテストの商品と重ならない言葉にする。
    const word = `さがす${Date.now().toString(36)}`;
    const producer = await createProducer(db);
    const removed = await createProducer(db);
    const byName = await createProduct(producer.producerId, {
      name: `${word}の実`,
      status: "published",
      publishedAt: hoursAgo(2),
    });
    const byDescription = await createProduct(producer.producerId, {
      name: "説明で見つかる商品",
      description: `一行目です。\n${word.toUpperCase()}と書いた100%の説明です。`,
      status: "published",
      publishedAt: hoursAgo(1),
    });
    await createProduct(producer.producerId, {
      name: "言葉のない商品",
      status: "published",
    });
    await createProduct(producer.producerId, {
      name: `${word}の下書き`,
      status: "draft",
    });
    await createProduct(producer.producerId, {
      name: `${word}の非公開`,
      status: "archived",
    });
    await createProduct(removed.producerId, {
      name: `${word}の役割が外れた森びとの商品`,
      status: "published",
    });
    await removeProducerRole(removed.producerId);

    const found = await searchPublicProducts(deps, {
      keyword: word,
      limit: 100,
    });
    expect(found.products.map((product) => product.productId)).toEqual([
      byDescription,
      byName,
    ]);
    expect(found.total).toBe(2);

    // 2つの言葉は、両方を含む商品だけ。「%」は、文字として探す。
    expect(
      (
        await searchPublicProducts(deps, {
          keyword: `${word} 100%`,
          limit: 100,
        })
      ).products.map((product) => product.productId),
    ).toEqual([byDescription]);
    // 受け付けない言葉(空、51文字、6つの言葉)には、何も返さない(すべての商品を返さない)。
    for (const keyword of ["", " ", "あ".repeat(51), "a b c d e f"]) {
      expect(await searchPublicProducts(deps, { keyword, limit: 100 })).toEqual(
        {
          products: [],
          total: 0,
        },
      );
    }
    // 読み飛ばす件数が全体に届いても、全体の件数を返す。
    expect(
      await searchPublicProducts(deps, {
        keyword: word,
        limit: 24,
        offset: 24,
      }),
    ).toEqual({ products: [], total: 2 });
  });

  it("ログインしていない人は、商品を書き換えられない", async () => {
    const producer = await createProducer(db);
    const productId = await createProduct(producer.producerId, {
      name: "書き換えられない商品",
      status: "published",
    });
    const anon = createTestAnonClient();
    const updated = await anon
      .from("products")
      .update({ price: 1 })
      .eq("id", productId);
    expect(updated.error).toMatchObject({ code: "42501" });
    const deleted = await anon.from("products").delete().eq("id", productId);
    expect(deleted.error).toMatchObject({ code: "42501" });
  });
});
