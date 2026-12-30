import "server-only";

import { randomUUID } from "node:crypto";

import { requireEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createPublicClient } from "@/lib/supabase/public";
import { createUserClient } from "@/lib/supabase/user";
import { getSignedInAccount } from "@/modules/account";
import { getProducerRecipient } from "@/modules/producer";

import * as photos from "./photos";
import * as productCheck from "./product-check";
import * as productHide from "./product-hide";
import * as productReport from "./product-report";
import * as products from "./products";
import * as publicProducts from "./public-products";
import * as shippingRateTable from "./shipping-rate-table";

// 商品と送料(基本設計書の SYS-035)。商品(ENT-009)と、運賃表(ENT-010、ENT-011、ENT-035)のデータを持つ。
// 購入者に見せる読み取りと、送り先を選ぶ前に示す送料も、ここに置く(Issue #432)。

export type {
  ArchiveProductResult,
  DeleteDraftResult,
  FulfillmentMethod,
  OwnProductsPage,
  OwnProductsView,
  Product,
  ProductField,
  ProductInput,
  ProductInputError,
  ProductListStatus,
  ProductOwner,
  ProductStatus,
  ProductSummary,
  ProductValidation,
  ProductValue,
  PublishProductResult,
  SalesStopNoteReading,
  SetSalesStopNoteResult,
  SaveProductResult,
  SaveProductTarget,
  SetSalesStoppedResult,
  ShippingFeeType,
  TaxRate,
  UnarchiveProductResult,
} from "./products";
export {
  COOL_SIZE_MAX,
  DEFAULT_UNIT_LABEL,
  DELIVERY_DAYS_MAX,
  DESCRIPTION_MAX_LENGTH,
  DESCRIPTION_TEMPLATE,
  FLAT_SHIPPING_FEE_MAX,
  LABELING_MAX_LENGTH,
  MAX_QUANTITY_MAX,
  missingForPublish,
  NAME_MAX_LENGTH,
  ORDER_QUESTION_MAX_LENGTH,
  PHOTOS_MAX_COUNT,
  OWN_PRODUCTS_PAGE_SIZE,
  OWN_PRODUCTS_VIEWS,
  PICKUP_PLACE_MAX_LENGTH,
  PREPARATION_DAYS_MAX,
  PRICE_MAX,
  PRICE_MIN,
  productListStatus,
  readSalesStopNote,
  REGIONAL_SIZES,
  SALES_STOP_NOTE_MAX_LENGTH,
  UNIT_LABEL_MAX_LENGTH,
  STOCK_MAX,
  validateProductInput,
} from "./products";
export type { PayoutEstimate } from "./payout";
export {
  CARD_FEE_PERCENT,
  CARD_FEE_WITH_TAX_PERCENT,
  CONSUMPTION_TAX_PERCENT,
  estimatePayout,
} from "./payout";

// 森びとの商品を読む(SCR-037、SCR-038)。その人のログインの状態で読む(AUTH-040)。
// owner は、ログインしている森びとの、アクセストークンと森びとの id である(requireProducer が返す)。
// 一覧は、1ページ分(OWN_PRODUCTS_PAGE_SIZE)だけを読む。page は 1 から数える。
// view は、タブ(公開中、非公開、下書き)。管理者が公開停止にしている商品は、タブに入れず、hidden で返す。
export function listOwnProducts(
  owner: products.ProductOwner,
  page: number,
  view: products.OwnProductsView,
) {
  return products.listOwnProducts({ createUserClient }, owner, page, view);
}

export function getOwnProduct(owner: products.ProductOwner, productId: string) {
  return products.getOwnProduct({ createUserClient }, owner, productId);
}

// 商品を保存する。target が null のときは、新しい下書きを作る。直すときは、画面を開いたときの版の番号を渡す。
export function saveProduct(
  accessToken: string,
  target: products.SaveProductTarget,
  value: products.ProductValue,
) {
  return products.saveProduct({ createUserClient }, accessToken, target, value);
}

// 下書きを公開する(出品。FR-036、TRN-046)。
export function publishProduct(
  accessToken: string,
  productId: string,
  licenseConfirmed: boolean,
) {
  return products.publishProduct(
    { createUserClient },
    accessToken,
    productId,
    licenseConfirmed,
  );
}

// 商品の写真を1枚送るための URL を出す(FR-328、SYS-025)。その人のログインの状態で出すため、自分の写真だけを送れる。
export function createProductPhotoUpload(owner: products.ProductOwner) {
  return photos.createProductPhotoUpload({ createUserClient }, owner);
}

// 商品の写真の URL。だれでも見られる。
export function productPhotoUrl(path: string): string {
  return photos.productPhotoUrl(requireEnv("SUPABASE_URL"), path);
}

// どの商品にも使われていない写真を消す(OPS-043)。1日1回の処理が呼ぶ。
export function deleteUnusedProductPhotos() {
  return photos.deleteUnusedProductPhotos({ db: createAdminClient() });
}

// 販売を止める、または再開する(FR-033)。止めるときは、一言(FR-326)も書く。
export function setProductSalesStopped(
  accessToken: string,
  productId: string,
  stopped: boolean,
  note: string | null = null,
) {
  return products.setProductSalesStopped(
    { createUserClient },
    accessToken,
    productId,
    stopped,
    note,
  );
}

// 販売を止めている商品の、一言だけを直す(FR-326)。
export function setProductSalesStopNote(
  accessToken: string,
  productId: string,
  note: string | null,
) {
  return products.setProductSalesStopNote(
    { createUserClient },
    accessToken,
    productId,
    note,
  );
}

// 商品をコピーして、同じ内容の下書きを作る。
export function copyProduct(accessToken: string, productId: string) {
  return products.copyProduct({ createUserClient }, accessToken, productId);
}

// 公開した商品を非公開にする(FR-324)。販売を止めたかどうかと、お客さんへの一言は変わらない。
export function archiveProduct(accessToken: string, productId: string) {
  return products.archiveProduct({ createUserClient }, accessToken, productId);
}

// 非公開の商品を、公開に戻す(FR-324)。非公開にする前の状態(販売中か販売停止中)に戻る。
export function unarchiveProduct(accessToken: string, productId: string) {
  return products.unarchiveProduct(
    { createUserClient },
    accessToken,
    productId,
  );
}

// 下書きを削除する(FR-323)。
export function deleteDraftProduct(accessToken: string, productId: string) {
  return products.deleteDraftProduct(
    { createUserClient },
    accessToken,
    productId,
  );
}

export type {
  ShippingRateTableContent,
  ParseShippingRateCsvResult,
} from "./shipping-rate-csv";
export {
  COOL_ROW_LABEL,
  COOL_SIZES,
  decodeShippingRateCsv,
  formatShippingRateCsv,
  SHIPPING_REGIONS,
  SHIPPING_SIZES,
} from "./shipping-rate-csv";
export { shippingRateRowsFromOrigin } from "./shipping-rate-rows";
export type {
  ImportShippingRateTableResult,
  ShippingRateTable,
} from "./shipping-rate-table";
export { todayInJapan } from "./shipping-rate-table";
export {
  prefecturesOfShippingRegion,
  shippingRegionOfPrefecture,
} from "./shipping-regions";

export type {
  PublicProduct,
  PublicProductCardRow,
  PublicProductsPage,
  PublicProductsQuery,
  PublicProductState,
  PublicProductSummary,
} from "./public-products";
// toPublicProductSummary は、商品を並べる、ほかのモジュールの読み取り(トップページのセクション)が、商品のカードの項目を作るのに使う。
export {
  PUBLIC_PRODUCTS_LIMIT_MAX,
  PUBLIC_PRODUCTS_PAGE_SIZE,
  toPublicProductSummary,
} from "./public-products";
export type {
  RegionalParcel,
  ShippingFeeProduct,
  ShippingFeeSummary,
  ShippingOrigin,
} from "./shipping-fee";
export {
  regionalShippingFee,
  regionalShippingFeeRange,
  summarizeShippingFee,
} from "./shipping-fee";

// 購入者に見せる商品の一覧を読む(SCR-008、SCR-010、トップページ。FR-031)。ログインしていない人の立場で読む。
export function listPublicProducts(
  query: publicProducts.PublicProductsQuery,
): Promise<publicProducts.PublicProductsPage> {
  return publicProducts.listPublicProducts({ createPublicClient }, query);
}

// 商品を、検索の言葉で探す(SCR-064。FR-297)。ログインしていない人の立場で読む。探す対象は、商品の一覧に出ている商品だけである。
export function searchPublicProducts(
  query: publicProducts.PublicProductSearchQuery,
): Promise<publicProducts.PublicProductsPage> {
  return publicProducts.searchPublicProducts({ createPublicClient }, query);
}

// 購入者に見せる商品を1つ読む(SCR-009)。下書き、森びとが非公開にした商品、役割が外れた森びとの商品には、null を返す。
export function getPublicProduct(
  productId: string,
): Promise<publicProducts.PublicProduct | null> {
  return publicProducts.getPublicProduct({ createPublicClient }, productId);
}

// 運賃表を読む(SCR-050、SCR-012。FR-029、FR-030)。だれでも読めるため、ログインしていない人の立場で読む。
export function getShippingRateTable(): Promise<shippingRateTable.ShippingRateTable> {
  return shippingRateTable.getShippingRateTable({ createPublicClient });
}

// 取り込む前に、CSV と確かめた日を確かめる(SCR-050。FR-029)。何も書き込まない。
export function checkShippingRateCsv(csv: string, checkedOn: string) {
  return shippingRateTable.checkShippingRateCsv(
    { todayInJapan: () => shippingRateTable.todayInJapan() },
    csv,
    checkedOn,
  );
}

// CSV を取り込み、運賃表をまとめて置き換える(SCR-050。FR-029)。
export function importShippingRateTable(
  accessToken: string,
  csv: string,
  checkedOn: string,
): Promise<shippingRateTable.ImportShippingRateTableResult> {
  return shippingRateTable.importShippingRateTable(
    {
      db: createAdminClient(),
      getSignedInAccount,
      todayInJapan: () => shippingRateTable.todayInJapan(),
    },
    accessToken,
    csv,
    checkedOn,
  );
}

export type {
  AdminProductsPage,
  AdminProductsQuery,
  AdminProductSummary,
  HideProductResult,
  OwnProductHide,
  ProductHide,
  ProductHideAction,
  ProductHideNoticeRecipient,
  ProductHideRecord,
  UnhideProductResult,
} from "./product-hide";
export {
  ADMIN_PRODUCTS_PAGE_SIZE,
  PRODUCT_HIDE_REASON_MAX_LENGTH,
} from "./product-hide";
export type { AdminProduct } from "./public-products";

function createProductHideDeps(): productHide.ProductHideDeps {
  return {
    db: createAdminClient(),
    createUserClient,
    getSignedInAccount,
    replaceHiddenPhotos: (productId) =>
      photos.replaceHiddenProductPhotos(
        { db: createAdminClient(), newId: randomUUID },
        productId,
      ),
  };
}

// 管理者が、理由を入れて、商品を公開停止にする。公開停止の商品には、別の理由の公開停止を追加する
// (SCR-049。FR-177、FR-178、FR-180、FR-184)。理由は、画面に入れられた文字のまま渡す。
export function hideProduct(
  accessToken: string,
  productId: string,
  reason: string,
): Promise<productHide.HideProductResult> {
  return productHide.hideProduct(
    createProductHideDeps(),
    accessToken,
    productId,
    reason,
  );
}

// 管理者が、理由を入れて、商品の公開停止を1件、解除する(SCR-049。FR-183、FR-184、FR-203、FR-221、FR-224)。
// hideRecordId は、解除のページが示していた公開停止の記録の id(listProductOpenHides の recordId)である。
export function unhideProduct(
  accessToken: string,
  productId: string,
  hideRecordId: string,
  reason: string,
): Promise<productHide.UnhideProductResult> {
  return productHide.unhideProduct(
    createProductHideDeps(),
    accessToken,
    productId,
    hideRecordId,
    reason,
  );
}

// 管理者が、商品の、解除されていない公開停止(理由、日時、記録の id)を読む(SCR-049)。商品の id ごとに、公開停止にした順に返す。
export function listProductOpenHides(
  accessToken: string,
  productIds: string[],
): Promise<Map<string, productHide.ProductHide[]>> {
  return productHide.listProductOpenHides(
    { createUserClient },
    accessToken,
    productIds,
  );
}

// 商品の公開停止の記録(SCR-049、SCR-007。FR-184)。管理者だけが読める。
export function listProductHideRecords(
  accessToken: string,
  productId: string,
): Promise<productHide.ProductHideRecord[]> {
  return productHide.listProductHideRecords(
    { createUserClient },
    accessToken,
    productId,
  );
}

// 森びとが、自分の公開停止の商品の、解除されていない公開停止(理由と日時)を読む(SCR-037、SCR-038)。商品の id ごとに返す。
export function listOwnProductOpenHides(
  owner: products.ProductOwner,
  productIds: string[],
): Promise<Map<string, productHide.OwnProductHide[]>> {
  return productHide.listOwnProductOpenHides(
    { createUserClient },
    owner,
    productIds,
  );
}

// 森びとが、自分の公開停止の商品の修正を、管理者に報告する(SCR-038。FR-353)。商品を保存したあとに呼ぶ。
// shownHideIds は、商品の更新の画面が示していた公開停止の記録の id(listOwnProductOpenHides の recordId)である。
export function reportProductHideFix(
  accessToken: string,
  productId: string,
  shownHideIds: string[],
): Promise<productHide.ReportProductHideFixResult> {
  return productHide.reportProductHideFix(
    { createUserClient },
    accessToken,
    productId,
    shownHideIds,
  );
}

// 森びとが、自分の商品のうち、管理者が公開停止にしている商品(名前)を読む(お知らせのページ)。
export function listOwnHiddenProducts(
  owner: products.ProductOwner,
): Promise<{ productId: string; name: string | null }[]> {
  return productHide.listOwnHiddenProducts({ createUserClient }, owner);
}

// 管理者が、商品の公開停止の1件について、修正が済んでいないことを、森びとに伝える(SCR-049。FR-354)。
// hideRecordId と fixReportedAt は、内容を入れるページが示していた値(listProductOpenHides の recordId と fixReportedAt)である。
export function sendProductHideUnresolved(
  accessToken: string,
  productId: string,
  hideRecordId: string,
  fixReportedAt: string,
  body: string,
): Promise<productHide.SendHideUnresolvedResult> {
  return productHide.sendProductHideUnresolved(
    createProductHideDeps(),
    accessToken,
    productId,
    hideRecordId,
    fixReportedAt,
    body,
  );
}

// 修正の報告があった商品(SCR-049)。ダッシュボードの件数から開いたときに並べる。
export function listFixReportedProducts(
  accessToken: string,
): Promise<productHide.AdminProductsPage> {
  return productHide.listFixReportedProducts({ createUserClient }, accessToken);
}

// ダッシュボード(SCR-046)に示す、修正の報告があった商品の数。
export function countFixReportedProducts(accessToken: string): Promise<number> {
  return productHide.countFixReportedProducts(
    { createUserClient },
    accessToken,
  );
}

// 管理者が、商品をさがす(SCR-049)。公開した商品と、管理者が公開停止にしている商品を返す。
export function listAdminProducts(
  accessToken: string,
  query: productHide.AdminProductsQuery,
): Promise<productHide.AdminProductsPage> {
  return productHide.listAdminProducts(
    { createUserClient },
    accessToken,
    query,
  );
}

// 管理者が、商品を1つ読む(SCR-049)。公開停止の商品と、森びとが非公開にした商品も読める。下書きは読めない。
export function getAdminProduct(
  accessToken: string,
  productId: string,
): Promise<publicProducts.AdminProduct | null> {
  return publicProducts.getAdminProduct(
    { createUserClient },
    accessToken,
    productId,
  );
}

// 管理者が公開停止にした商品の写真のうち、置き換えが終わっていないものを置き換える(OPS-051)。5分ごとの処理が呼ぶ。
export function replaceHiddenProductPhotos() {
  return photos.replaceHiddenProductPhotos({
    db: createAdminClient(),
    newId: randomUUID,
  });
}

// 商品の公開停止と、解除した通知(IF-082)の宛先と中身(IF-057)。「通知」が、送るときに呼ぶ。
export function getProductHideNoticeRecipient(notificationId: string) {
  return productHide.getProductHideNoticeRecipient(
    { db: createAdminClient(), getProducerRecipient },
    notificationId,
  );
}

// 修正が済んでいないことを伝える通知(IF-113)の宛先と中身(IF-057)。「通知」が、送るときに呼ぶ。
export function getProductHideUnresolvedRecipient(notificationId: string) {
  return productHide.getProductHideUnresolvedRecipient(
    { db: createAdminClient(), getProducerRecipient },
    notificationId,
  );
}

export type {
  CheckProductResult,
  CloseProductNoteResult,
  NotedProduct,
  OwnNotedProduct,
  OwnProductNote,
  ProductAdminNote,
  ProductAdminNoteRecipient,
  ProductCheckCounts,
  ProductCheckState,
  SendProductNoteResult,
  UncheckedProduct,
} from "./product-check";
export {
  ADMIN_PRODUCT_CHECK_LIST_SIZE,
  PRODUCT_ADMIN_NOTE_MAX_LENGTH,
} from "./product-check";

function createProductCheckDeps(): productCheck.ProductCheckDeps {
  return { db: createAdminClient(), createUserClient, getSignedInAccount };
}

// 管理者が、新しく公開した商品を確認済みにする(SCR-049)。
export function checkProduct(
  accessToken: string,
  productId: string,
): Promise<productCheck.CheckProductResult> {
  return productCheck.checkProduct(
    createProductCheckDeps(),
    accessToken,
    productId,
  );
}

// 管理者が、商品について気づいた点を、森びとに伝える(SCR-049)。内容は、画面に入れられた文字のまま渡す。
export function sendProductNote(
  accessToken: string,
  productId: string,
  body: string,
): Promise<productCheck.SendProductNoteResult> {
  return productCheck.sendProductNote(
    createProductCheckDeps(),
    accessToken,
    productId,
    body,
  );
}

// 管理者が、伝えた気づいた点を終える(SCR-049 の「確認した」)。noteId は、画面が示していた気づいた点の記録の id。
export function closeProductNote(
  accessToken: string,
  productId: string,
  noteId: string,
): Promise<productCheck.CloseProductNoteResult> {
  return productCheck.closeProductNote(
    createProductCheckDeps(),
    accessToken,
    productId,
    noteId,
  );
}

// 新しく公開した商品のうち、管理者がまだ確認していないもの(SCR-049)。管理者だけが読める。
export function listUncheckedProducts(accessToken: string) {
  return productCheck.listUncheckedProducts({ createUserClient }, accessToken);
}

// 気づいた点を伝えて、まだ終えていない商品(SCR-049)。管理者だけが読める。
// onlyEdited が true のときは、伝えたあとに森びとが編集した商品だけを返す。
export function listNotedProducts(
  accessToken: string,
  options?: { onlyEdited: boolean },
) {
  return productCheck.listNotedProducts(
    { createUserClient },
    accessToken,
    options,
  );
}

// 商品の、確認した記録と、気づいた点の記録(SCR-049)。管理者だけが読める。
export function getProductCheckState(
  accessToken: string,
  productId: string,
): Promise<productCheck.ProductCheckState> {
  return productCheck.getProductCheckState(
    { createUserClient },
    accessToken,
    productId,
  );
}

// ダッシュボード(SCR-046)に示す、確認していない商品の数と、気づいた点を伝えたあとに森びとが編集した商品の数。
export function countProductChecks(
  accessToken: string,
): Promise<productCheck.ProductCheckCounts> {
  return productCheck.countProductChecks({ createUserClient }, accessToken);
}

// 森びとが、自分の商品に届いている気づいた点を読む(SCR-037、SCR-038、お知らせ)。
export function listOwnProductNotes(
  owner: products.ProductOwner,
  productIds?: string[],
): Promise<productCheck.OwnProductNote[]> {
  return productCheck.listOwnProductNotes(
    { createUserClient },
    owner,
    productIds,
  );
}

// 森びとの「お知らせ」のページに並べる、気づいた点が届いている商品。
export function listOwnNotedProducts(
  owner: products.ProductOwner,
): Promise<productCheck.OwnNotedProduct[]> {
  return productCheck.listOwnNotedProducts({ createUserClient }, owner);
}

// 気づいた点を伝える通知の宛先と中身(IF-057)。「通知」が、送るときに呼ぶ。
export function getProductAdminNoteRecipient(notificationId: string) {
  return productCheck.getProductAdminNoteRecipient(
    { db: createAdminClient(), getProducerRecipient },
    notificationId,
  );
}

export type {
  AdminProductReport,
  AnswerProductReportResult,
  CheckProductReportResult,
  CloseProductReportResult,
  OwnProductReport,
  OwnUnansweredReport,
  ProductReportAnswer,
  ProductReportKind,
  ProductReportRefusal,
  SendProductReportResult,
} from "./product-report";
export {
  formatAnswerDue,
  PRODUCT_REPORT_ANSWER_LABELS,
  PRODUCT_REPORT_KIND_LABELS,
  PRODUCT_REPORT_TEXT_MAX_LENGTH,
} from "./product-report";

function createProductReportReadDeps() {
  return {
    createUserClient,
    todayInJapan: () => shippingRateTable.todayInJapan(),
  };
}

// 会員が、その商品を報告できるか(報告のページを開いたとき)。
export function checkProductReport(accessToken: string, productId: string) {
  return productReport.checkProductReport(
    { createUserClient },
    accessToken,
    productId,
  );
}

// 会員が、商品を報告する。種類と内容は、画面に入れられた文字のまま渡す。
export function sendProductReport(
  accessToken: string,
  productId: string,
  input: { kind: string; body: string },
): Promise<productReport.SendProductReportResult> {
  return productReport.sendProductReport(
    { createUserClient },
    accessToken,
    productId,
    input,
  );
}

// 森びとの「お知らせ」のページに並べる、まだ答えていない報告。
export function listOwnUnansweredReports(
  owner: products.ProductOwner,
): Promise<productReport.OwnUnansweredReport[]> {
  return productReport.listOwnUnansweredReports(
    createProductReportReadDeps(),
    owner,
  );
}

// 森びとが、自分の商品への報告を1件読む(答える画面)。
export function getOwnProductReport(
  owner: products.ProductOwner,
  reportId: string,
): Promise<productReport.OwnProductReport | null> {
  return productReport.getOwnProductReport(
    createProductReportReadDeps(),
    owner,
    reportId,
  );
}

// 森びとが、自分の商品への報告に答える。答えと理由は、画面に入れられた文字のまま渡す。
export function answerProductReport(
  accessToken: string,
  reportId: string,
  input: { answer: string; reason: string },
): Promise<productReport.AnswerProductReportResult> {
  return productReport.answerProductReport(
    { createUserClient },
    accessToken,
    reportId,
    input,
  );
}

// 管理者が、報告を対応済みにする(SCR-049)。
export function closeProductReport(
  accessToken: string,
  productId: string,
  reportId: string,
): Promise<productReport.CloseProductReportResult> {
  return productReport.closeProductReport(
    { db: createAdminClient(), getSignedInAccount },
    accessToken,
    productId,
    reportId,
  );
}

// 対応が要る報告がある商品(SCR-049 の「対応が要る商品」)。管理者だけが読める。
export function listReportedProducts(
  accessToken: string,
): Promise<productHide.AdminProductsPage> {
  return productReport.listReportedProducts({ createUserClient }, accessToken);
}

// ダッシュボード(SCR-046)に示す、対応が要る商品の数。
export function countReportedProducts(accessToken: string): Promise<number> {
  return productReport.countReportedProducts({ createUserClient }, accessToken);
}

// 商品への報告と、森びとの答え(SCR-049)。管理者だけが読める。
export function listProductReports(
  accessToken: string,
  productIds: string[],
  options: { onlyNeeded: boolean },
): Promise<productReport.AdminProductReport[]> {
  return productReport.listProductReports(
    { createUserClient },
    accessToken,
    productIds,
    options,
  );
}

// 商品の報告が届いたことを伝える通知の宛先と中身(IF-057)。「通知」が、送るときに呼ぶ。
export function getProductReportRecipient(notificationId: string) {
  return productReport.getProductReportRecipient(
    { db: createAdminClient(), getProducerRecipient },
    notificationId,
  );
}
