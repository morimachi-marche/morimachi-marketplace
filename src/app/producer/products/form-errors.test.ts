import { describe, expect, it } from "vitest";

import type { ProductInput } from "@/modules/product";

import { remainingErrorFields, visibleProductFields } from "./form-errors";

const empty: ProductInput = {
  name: "",
  description: "",
  price: "",
  stock: "",
  labeling: "",
  unitLabel: "個",
  taxRate: "",
  maxQuantity: "1",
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

function names(...args: Parameters<typeof remainingErrorFields>): string[] {
  return remainingErrorFields(...args).map(({ label }) => label);
}

describe("remainingErrorFields", () => {
  it("何も変えていないときは、誤りになった欄を、画面の並びの順に返す", () => {
    expect(names(["stock", "name", "photoPaths"], empty, empty)).toEqual([
      "商品の写真",
      "商品の名前",
      "在庫の数",
    ]);
  });

  it("値を入れた欄は返さず、送った値に戻すと、また返す", () => {
    const sent = { ...empty, price: "10" };
    expect(names(["name", "price"], sent, { ...sent, price: "1000" })).toEqual([
      "商品の名前",
    ]);
    expect(names(["name", "price"], sent, { ...sent })).toEqual([
      "商品の名前",
      "価格(税込)",
    ]);
  });

  it("長すぎた任意の欄は、空にしても直したものとする", () => {
    const sent = { ...empty, labeling: "あ".repeat(3000) };
    expect(names(["labeling"], sent, { ...sent, labeling: "" })).toEqual([]);
  });

  it("改行のある欄は、送った値の改行が CRLF になっていても、変えていなければ返す", () => {
    const sent = { ...empty, description: "▼ 量\r\n\r\n▼ こだわり" };
    const current = { ...empty, description: "▼ 量\n\n▼ こだわり" };
    expect(names(["description"], sent, current)).toEqual(["説明"]);
    expect(
      names(["description"], sent, { ...current, description: "▼ 量" }),
    ).toEqual([]);
  });

  it("写真を加えると、写真の欄を返さない", () => {
    expect(
      names(["photoPaths"], empty, { ...empty, photoPaths: ["a.jpg"] }),
    ).toEqual([]);
  });

  it("受け渡しの方法を変えて、画面から消えた欄は返さない", () => {
    const sent = { ...empty, fulfillmentMethod: "shipping" };
    expect(
      names(["shippingFeeType", "deliveryDays", "name"], sent, {
        ...sent,
        fulfillmentMethod: "pickup",
      }),
    ).toEqual(["商品の名前"]);
  });

  it("クール宅急便をやめると、荷物のサイズの誤りを返さない", () => {
    const sent = {
      ...empty,
      fulfillmentMethod: "shipping",
      shippingFeeType: "regional",
      regionalSize: "160",
      regionalCool: "on",
    };
    expect(names(["regionalSize"], sent, sent)).toEqual(["荷物のサイズ"]);
    expect(
      names(["regionalSize"], sent, { ...sent, regionalCool: "" }),
    ).toEqual([]);
  });

  it("受け渡しの方法を変えると、範囲が変わる日数の誤りを返さない", () => {
    const sent = {
      ...empty,
      fulfillmentMethod: "shipping",
      acceptsDeliveryDate: "on",
      preparationDays: "0",
    };
    expect(names(["preparationDays"], sent, sent)).toEqual([
      "届く日を選べる日",
    ]);
    expect(
      names(["preparationDays"], sent, {
        ...sent,
        fulfillmentMethod: "pickup",
      }),
    ).toEqual([]);
  });
});

describe("visibleProductFields", () => {
  it("締め切り時刻の欄は、受け取れる日が0日のときだけ出す", () => {
    const shown = (preparationDays: string) =>
      visibleProductFields({
        ...empty,
        fulfillmentMethod: "pickup",
        preparationDays,
      }).some(({ field }) => field === "sameDayOrderDeadline");
    expect(shown("0")).toBe(true);
    expect(shown("０")).toBe(true);
    expect(shown("1")).toBe(false);
    expect(shown("")).toBe(false);
  });

  it("欄は、画面の順(商品のこと、受け渡し、税率、価格、お客さんに書いてもらうこと)で返す", () => {
    const fields = visibleProductFields({
      ...empty,
      fulfillmentMethod: "shipping",
      shippingFeeType: "flat",
    }).map(({ field }) => field);
    const order = (field: string) => fields.indexOf(field as never);
    expect(order("description")).toBeLessThan(order("unitLabel"));
    expect(order("unitLabel")).toBeLessThan(order("stock"));
    expect(order("stock")).toBeLessThan(order("fulfillmentMethod"));
    expect(order("acceptsBuyerReturns")).toBeLessThan(order("taxRate"));
    expect(order("taxRate")).toBeLessThan(order("price"));
    expect(order("price")).toBeLessThan(order("orderQuestion"));
  });

  it("返品の手数料の欄は、返品を受ける、送料無料の商品と、送料無料になる数を入れた商品にだけ出す", () => {
    const shown = (change: Partial<ProductInput>) =>
      visibleProductFields({
        ...empty,
        fulfillmentMethod: "shipping",
        shippingFeeType: "free",
        acceptsBuyerReturns: "yes",
        ...change,
      }).map(({ field }) => field);
    expect(shown({})).toContain("returnFee");
    expect(shown({}).indexOf("returnFee")).toBe(
      shown({}).indexOf("acceptsBuyerReturns") + 1,
    );
    expect(
      shown({ shippingFeeType: "flat", freeShippingMinQuantity: "3" }),
    ).toContain("returnFee");
    expect(
      shown({ shippingFeeType: "regional", freeShippingMinQuantity: "2" }),
    ).toContain("returnFee");
    expect(shown({ shippingFeeType: "flat" })).not.toContain("returnFee");
    expect(shown({ acceptsBuyerReturns: "no" })).not.toContain("returnFee");
    expect(shown({ acceptsBuyerReturns: "" })).not.toContain("returnFee");
    expect(shown({ fulfillmentMethod: "pickup" })).not.toContain("returnFee");
  });

  it("店で受け取る商品では、発送の欄を出さず、受け取る日の欄の名前を変える", () => {
    const labels = visibleProductFields({
      ...empty,
      fulfillmentMethod: "pickup",
    }).map(({ label }) => label);
    expect(labels).toContain("受け取れる日");
    expect(labels).toContain("キャンセル料");
    expect(labels).not.toContain("届く日を選べる日");
    expect(labels).not.toContain("送料");
    expect(labels).not.toContain("発送までの日数");
  });
});
