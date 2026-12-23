"use server";

import { notFound, redirect } from "next/navigation";

import { getLoggedInMember } from "@/lib/current-member";
import {
  archiveProduct,
  copyProduct,
  deleteDraftProduct,
  type OwnProductsView,
  readSalesStopNote,
  setProductSalesStopNote,
  setProductSalesStopped,
  unarchiveProduct,
} from "@/modules/product";

import { PRODUCT_LIST_PATH, productEditPath, productListPath } from "./state";

// 商品の一覧(SCR-037)の操作の入口。入力を受け取り、モジュールを呼ぶだけにする(SYS-050)。
// 状態を変える操作は、送り元を確かめる Server Actions で受ける(AUTH-002)。
// 自分の商品だけを書けることと、ログインを終えた、役割が外れていない森びとかは、書き込みのデータベースの関数が、
// その人のログインの状態で確かめる(AUTH-030、AUTH-039)。ログインしていないときと、森びとでないときは、一覧を開き直し、
// ページの確かめ(requireProducer)に、行き先を任せる。

// 商品をコピーして、同じ内容の下書きを作り、その下書きを直す画面を開く(FR-313)。
export async function copyProductAction(formData: FormData): Promise<void> {
  const productId = text(formData.get("productId"));
  const member = await getLoggedInMember();
  if (!member) {
    redirect(PRODUCT_LIST_PATH);
  }
  const copied = await copyProduct(member.accessToken, productId);
  switch (copied.status) {
    case "saved":
      redirect(`${productEditPath(copied.productId)}?result=copied`);
    case "not_found":
      notFound();
    case "not_producer":
      redirect(PRODUCT_LIST_PATH);
    default:
      throw new Error(`商品をコピーできませんでした: ${copied.status}`);
  }
}

// 販売を止める、または再開する(FR-033)。止めるときは、お客さんへの一言(FR-326)も書く。
// 終えたら、同じページの一覧に戻り、結果を示す。
export async function setSalesStoppedAction(formData: FormData): Promise<void> {
  const productId = text(formData.get("productId"));
  const stopped = text(formData.get("stopped")) === "true";
  const { page, view } = listPosition(formData);
  const invalidNote = productListPath(page, view, {
    result: "note_invalid",
    product: productId,
  });
  // 再開するときは、一言を読まない(一言は変えない)。
  const note = stopped
    ? readSalesStopNote(text(formData.get("note")))
    : { ok: true as const, note: null };
  if (!note.ok) {
    // 画面は、上限を超えると送れないようにしている。画面を通さずに送られたときに、ここで断る。
    redirect(invalidNote);
  }
  const member = await getLoggedInMember();
  if (!member) {
    redirect(productListPath(page, view));
  }
  const result = await setProductSalesStopped(
    member.accessToken,
    productId,
    stopped,
    note.note,
  );
  switch (result) {
    case "saved":
      redirect(
        productListPath(page, view, {
          result: stopped ? "stopped" : "resumed",
          product: productId,
        }),
      );
    case "invalid":
      redirect(invalidNote);
    case "not_found":
      notFound();
    case "not_published":
    case "not_producer":
      // 下書きと保管中の商品は、販売を止めない。画面を開いたあとに状態が変わったときは、一覧を開き直して今の状態を示す。
      redirect(productListPath(page, view));
  }
}

// 販売を止めている商品の「一言を編集する」(FR-326)。販売の停止と再開は変えない。終えたら、同じページの一覧に戻り、結果を示す。
// 欄を開いたあとに、別の画面で販売を再開していたときは、保存せずに、販売中であることを示す(再開した商品を、また止めないため)。
export async function setSalesStopNoteAction(
  formData: FormData,
): Promise<void> {
  const productId = text(formData.get("productId"));
  const { page, view } = listPosition(formData);
  const note = readSalesStopNote(text(formData.get("note")));
  if (!note.ok) {
    // 画面は、上限を超えると送れないようにしている。画面を通さずに送られたときに、ここで断る。
    redirect(
      productListPath(page, view, {
        result: "note_invalid",
        product: productId,
      }),
    );
  }
  const member = await getLoggedInMember();
  if (!member) {
    redirect(productListPath(page, view));
  }
  const result = await setProductSalesStopNote(
    member.accessToken,
    productId,
    note.note,
  );
  switch (result) {
    case "saved":
    case "not_stopped":
    case "invalid":
      redirect(
        productListPath(page, view, {
          result: `note_${result}`,
          product: productId,
        }),
      );
    case "not_found":
      notFound();
    case "not_published":
    case "not_producer":
      // 欄を開いたあとに保管された商品などは、一覧を開き直して今の状態を示す。
      redirect(productListPath(page, view));
  }
}

// 公開した商品を保管する(FR-324)。終えたら、同じページの一覧に戻り、結果を示す。
export async function archiveProductAction(formData: FormData): Promise<void> {
  const productId = text(formData.get("productId"));
  const { page, view } = listPosition(formData);
  const member = await getLoggedInMember();
  if (!member) {
    redirect(productListPath(page, view));
  }
  const result = await archiveProduct(member.accessToken, productId);
  switch (result) {
    case "archived":
      redirect(productListPath(page, view, { result: "archived" }));
    case "not_found":
      notFound();
    case "not_published":
    case "not_producer":
      redirect(productListPath(page, view));
  }
}

// 保管を解除して、公開に戻す(FR-324)。商品を直す画面から押したときも、一覧の保管中の表示に戻る。
export async function unarchiveProductAction(
  formData: FormData,
): Promise<void> {
  const productId = text(formData.get("productId"));
  const { page, view } = listPosition(formData);
  const member = await getLoggedInMember();
  if (!member) {
    redirect(productListPath(page, view));
  }
  const result = await unarchiveProduct(member.accessToken, productId);
  switch (result) {
    case "restored":
      redirect(productListPath(page, view, { result: "restored" }));
    case "not_found":
      notFound();
    case "not_archived":
    case "not_producer":
      redirect(productListPath(page, view));
  }
}

// 下書きを削除する(FR-323)。画面で確かめてから送る。終えたら、同じページの一覧に戻り、結果を示す。
export async function deleteDraftAction(formData: FormData): Promise<void> {
  const productId = text(formData.get("productId"));
  const { page, view } = listPosition(formData);
  const member = await getLoggedInMember();
  if (!member) {
    redirect(productListPath(page, view));
  }
  const result = await deleteDraftProduct(member.accessToken, productId);
  switch (result) {
    case "deleted":
      redirect(productListPath(page, view, { result: "deleted" }));
    case "not_found":
      // 2回押したときなど、もう消えている下書きは、一覧を開き直して今の状態を示す。
      redirect(productListPath(page, view));
    case "not_draft":
    case "not_producer":
      redirect(productListPath(page, view));
  }
}

// 操作の前に開いていた一覧の表示とページ。
function listPosition(formData: FormData): {
  page: number;
  view: OwnProductsView;
} {
  const page = Number(text(formData.get("page")));
  return {
    page: Number.isSafeInteger(page) && page >= 1 ? page : 1,
    view: text(formData.get("view")) === "archived" ? "archived" : "active",
  };
}

function text(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}
