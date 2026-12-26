"use server";

import { notFound, redirect } from "next/navigation";

import { getLoggedInMember } from "@/lib/current-member";
import {
  missingForPublish,
  type ProductInput,
  publishProduct,
  saveProduct,
  validateProductInput,
} from "@/modules/product";

import {
  PRODUCT_NEW_PATH,
  productEditPath,
  type ProductFormState,
  type ProductFormTarget,
  productPublishedPath,
} from "./state";

// 商品の登録と更新の画面(SCR-038)の入口。入力を確かめ、モジュールを呼ぶだけにする(SYS-050)。
// 状態を変える操作は、送り元を確かめる Server Actions で受ける(AUTH-002)。
// 自分の商品だけを書けることと、ログインを終えた、役割が外れていない森びとかは、書き込みのデータベースの関数が、
// その人のログインの状態で確かめる(AUTH-030、AUTH-039)。ログインしていないときと、森びとでないときは、ページを開き直し、
// ページの確かめ(requireProducer)に、行き先を任せる。
//
// 押したボタン(intent)で、することを分ける。
//   draft: 下書きに保存する(FR-311)。
//   publish: 下書きに保存してから、公開する(FR-312、FR-314)。公開できなかったときも、入れた値は下書きに残る。
//   update: 公開中の商品の変更を保存する。出品の条件を満たす値でだけ保存できる(FR-312)。
export async function saveProductAction(
  _previous: ProductFormState,
  formData: FormData,
): Promise<ProductFormState> {
  const intent = text(formData.get("intent"));
  const target = readTarget(formData);
  const input = readInput(formData);
  const licenseConfirmed = formData.get("licenseConfirmed") === "on";
  const currentPath = target
    ? productEditPath(target.productId)
    : PRODUCT_NEW_PATH;

  const member = await getLoggedInMember();
  if (!member) {
    redirect(currentPath);
  }
  const validation = validateProductInput(input);
  if (!validation.ok) {
    return {
      status: "invalid",
      errors: validation.errors,
      input,
      target,
      licenseConfirmed,
    };
  }
  const value = validation.value;

  const saved = await saveProduct(member.accessToken, target, value);
  switch (saved.status) {
    case "saved":
      break;
    case "conflict":
    case "fulfillment_locked":
    case "photo_missing":
    case "invalid":
      return {
        status: "save_failed",
        failure: saved.status,
        missing: intent === "update" ? missingForPublish(value) : [],
        input,
        target,
        licenseConfirmed,
      };
    case "archived":
      // 画面を開いたあとに、ほかの画面で保管された。商品を直す画面を開き直し、保管中であることを示す。
      redirect(currentPath);
    case "not_found":
      notFound();
    case "not_producer":
      redirect(currentPath);
  }

  const savedTarget = { productId: saved.productId, version: saved.version };
  if (intent === "update") {
    redirect(`${productEditPath(saved.productId)}?result=saved`);
  }
  if (intent !== "publish") {
    redirect(`${productEditPath(saved.productId)}?result=draft_saved`);
  }

  const published = await publishProduct(
    member.accessToken,
    saved.productId,
    licenseConfirmed,
  );
  switch (published) {
    case "published":
      redirect(productPublishedPath(saved.productId));
    case "not_found":
      notFound();
    case "not_producer":
      redirect(productEditPath(saved.productId));
    default:
      return {
        status: "not_published",
        publish: published,
        missing: published === "incomplete" ? missingForPublish(value) : [],
        input,
        target: savedTarget,
        licenseConfirmed,
      };
  }
}

function readTarget(formData: FormData): ProductFormTarget {
  const productId = text(formData.get("productId"));
  const version = Number(text(formData.get("version")));
  if (productId === "" || !Number.isSafeInteger(version)) {
    return null;
  }
  return { productId, version };
}

function readInput(formData: FormData): ProductInput {
  return {
    name: text(formData.get("name")),
    description: text(formData.get("description")),
    price: text(formData.get("price")),
    stock: text(formData.get("stock")),
    labeling: text(formData.get("labeling")),
    unitLabel: text(formData.get("unitLabel")),
    taxRate: text(formData.get("taxRate")),
    maxQuantity: text(formData.get("maxQuantity")),
    fulfillmentMethod: text(formData.get("fulfillmentMethod")),
    shippingFeeType: text(formData.get("shippingFeeType")),
    flatShippingFee: text(formData.get("flatShippingFee")),
    freeShippingMinQuantity: text(formData.get("freeShippingMinQuantity")),
    regionalSize: text(formData.get("regionalSize")),
    regionalCool: text(formData.get("regionalCool")),
    noHokkaidoOkinawa: text(formData.get("noHokkaidoOkinawa")),
    deliveryDays: text(formData.get("deliveryDays")),
    acceptsDeliveryDate: text(formData.get("acceptsDeliveryDate")),
    preparationDays: text(formData.get("preparationDays")),
    sameDayOrderDeadline: text(formData.get("sameDayOrderDeadline")),
    pickupPlace: text(formData.get("pickupPlace")),
    cancellationFeePercent: text(formData.get("cancellationFeePercent")),
    acceptsBuyerReturns: text(formData.get("acceptsBuyerReturns")),
    returnFee: text(formData.get("returnFee")),
    orderQuestion: text(formData.get("orderQuestion")),
    orderAnswerRequired: text(formData.get("orderAnswerRequired")),
    photoPaths: formData.getAll("photoPaths").map(text),
  };
}

function text(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}
