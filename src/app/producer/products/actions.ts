"use server";

import { notFound, redirect } from "next/navigation";

import { getLoggedInMember } from "@/lib/current-member";
import {
  missingForPublish,
  type ProductInput,
  publishProduct,
  reportProductHideFix,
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
//   update: 公開中の商品と、非公開の商品の変更を保存する。出品の条件を満たす値でだけ保存できる(FR-312)。
//           公開停止の商品では、保存したあとに、修正を森町マルシェに報告する(FR-353)。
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
    case "not_found":
      notFound();
    case "not_producer":
      redirect(currentPath);
  }

  const savedTarget = { productId: saved.productId, version: saved.version };
  if (intent === "update") {
    // 公開停止の商品の保存は、「保存して、修正を報告する」である(Issue #478。FR-353)。保存したあとに、画面が示していた
    // 公開停止について、修正を森町マルシェに報告する。保存できなかったときは、報告しない。
    // 示していた公開停止が、保存の間にすべて解除されていたときは、報告はなく、保存した結果だけを示す。
    const shownHideIds = formData
      .getAll("shownHideId")
      .filter((value): value is string => typeof value === "string");
    if (shownHideIds.length > 0) {
      const reported = await reportProductHideFix(
        member.accessToken,
        saved.productId,
        shownHideIds,
      );
      switch (reported) {
        case "reported":
          redirect(`${productEditPath(saved.productId)}?result=fix_reported`);
        case "not_hidden":
          break;
        case "not_found":
          notFound();
        case "not_producer":
          redirect(currentPath);
      }
    }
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
