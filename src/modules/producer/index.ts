import "server-only";

import { randomUUID } from "node:crypto";

import { requireEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createPublicClient } from "@/lib/supabase/public";
import { createUserClient } from "@/lib/supabase/user";
import {
  createInvitedAccount,
  deleteInvitedAccount,
  expiringLinkTokenHash,
  expiringLinkUrl,
  getMemberRecipient,
  getSignedInAccount,
  issueExpiringLink,
  type LoggedInMember,
} from "@/modules/account";
import { createStripeGateway, type ProducerScreen } from "@/modules/stripe";

import * as applications from "./applications";
import * as consent from "./consent";
import * as invitations from "./invitations";
import * as management from "./management";
import * as page from "./page";
import * as pageArticles from "./page-articles";
import * as pageHide from "./page-hide";
import * as pagePhotos from "./page-photos";
import * as profile from "./profile";
import * as publicList from "./public-list";
import * as recipients from "./notification-recipients";
import * as screen from "./screen";
import * as shopClosures from "./shop-closures";
import * as stripeAccount from "./stripe-account";
import * as stripeAccountState from "./stripe-account-state";

// 生産者(基本設計書の SYS-034)。生産者の招待(ENT-006)と、生産者(ENT-005)のデータを持つ。

export type {
  CancelInvitationResult,
  OpenInvitation,
  ResendInvitationResult,
  SendInvitationResult,
} from "./invitations";
export type {
  DeclineApplicationResult,
  HandledShopApplication,
  InviteApplicantResult,
  OpenShopApplication,
  ShopApplicationInput,
  SubmitShopApplicationResult,
} from "./applications";
export { SHOP_APPLICATION_MAX_LENGTHS } from "./applications";
export type {
  ConsentInput,
  ConsentResult,
  InvitationLinkCheck,
  ReissueResult,
  UnusableInvitationStatus,
} from "./consent";
export type {
  ChangeFeeRateResult,
  FeeRateChange,
  ProducerDetail,
  ProducerSummary,
} from "./management";
export { isPageFixReported, isPaymentsStopped } from "./management";
export type {
  LegalNotice,
  LegalNoticeField,
  LegalNoticeInput,
  ProducerProfile,
  ProfileInputError,
  PublicProducerSeller,
  SaveProfileResult,
  SellerType,
  ShippingOriginField,
  ShippingOriginInput,
  YamatoCreditContractField,
  YamatoCreditContractInput,
} from "./profile";
export {
  DISPLAY_NAME_MAX_LENGTH,
  producerNameForAdmin,
  REPRESENTATIVE_NAME_MAX_LENGTH,
  SELLER_ADDRESS_LINE_MAX_LENGTH,
  SELLER_BUILDING_MAX_LENGTH,
  SELLER_NAME_MAX_LENGTH,
  validateLegalNotice,
  validateShippingOrigin,
  validateYamatoCreditContract,
} from "./profile";
export type {
  PageField,
  PageInput,
  PageInputError,
  PagePublishField,
  PageValue,
  ProducerPage,
  ProducerPageState,
  PublishPageResult,
  SavePageResult,
  ShopField,
  ShopInput,
  ShopValue,
  UnpublishPageResult,
} from "./page";
export {
  BUSINESS_HOURS_MAX_LENGTH,
  INTRODUCTION_MAX_LENGTH,
  missingForPublicPage,
  OFFERINGS_MAX_LENGTH,
  PAGE_PUBLISH_FIELDS,
  producerPageState,
  SHOP_ADDRESS_MAX_LENGTH,
  validatePage,
  validateShop,
} from "./page";
export type {
  ArticleField,
  ArticleInput,
  ArticleInputError,
  ArticleValue,
  DeleteArticleResult,
  MoveArticleResult,
  PageArticle,
  SaveArticleResult,
} from "./page-articles";
export {
  ARTICLE_BODY_MAX_LENGTH,
  ARTICLE_HEADING_MAX_LENGTH,
  ARTICLE_MAX_COUNT,
  validateArticle,
} from "./page-articles";
export type {
  HidePageResult,
  OwnPageHide,
  PageHide,
  PageHideAction,
  PageHideRecord,
  UnhidePageResult,
} from "./page-hide";
export { PAGE_HIDE_REASON_MAX_LENGTH } from "./page-hide";
export type { PageLinkField } from "./page-links";
export type { PublicProducersPage, PublicProducerSummary } from "./public-list";
export { PUBLIC_PRODUCERS_PAGE_SIZE } from "./public-list";
export type {
  ProducerInvitationRecipient,
  ProducerPageHideNoticeRecipient,
  ProducerStripeNoticeRecipient,
} from "./notification-recipients";
export type {
  ProducerScreenSessionResult,
  ProducerScreenState,
} from "./screen";
export type {
  SaveShopClosuresResult,
  ShopClosures,
  ShopClosuresInput,
} from "./shop-closures";
export type { StripeAccountResult } from "./stripe-account";
export type { CheckResult, SyncResult } from "./stripe-account-state";
export { PRODUCER_INVITATION_PATH } from "./invitations";

function createInvitationDeps(): invitations.InvitationDeps {
  return {
    db: createAdminClient(),
    createUserClient,
    getSignedInAccount,
    issueExpiringLink,
    newId: randomUUID,
  };
}

// 生産者の招待を、メールアドレスを指定して送る(SCR-047 の入力欄。FR-001、FR-004、FR-219)。
// 入口は、メールアドレスの形を確かめてから呼ぶ。
export function sendProducerInvitation(
  accessToken: string,
  email: string,
): Promise<invitations.SendInvitationResult> {
  return invitations.sendInvitation(createInvitationDeps(), accessToken, email);
}

// 一覧の行から、生産者の招待を送り直す(SCR-047。FR-219)。招待の id で送り直す。
export function resendProducerInvitation(
  accessToken: string,
  invitationId: string,
): Promise<invitations.ResendInvitationResult> {
  return invitations.resendInvitation(
    createInvitationDeps(),
    accessToken,
    invitationId,
  );
}

// まだ受けられていない生産者の招待を取り消す(SCR-047。FR-231)。
export function cancelProducerInvitation(
  accessToken: string,
  invitationId: string,
): Promise<invitations.CancelInvitationResult> {
  return invitations.cancelInvitation(
    createInvitationDeps(),
    accessToken,
    invitationId,
  );
}

// まだ受けられていない生産者の招待の一覧(SCR-047。FR-230)。
export function listOpenProducerInvitations(
  accessToken: string,
): Promise<invitations.OpenInvitation[]> {
  return invitations.listOpenInvitations({ createUserClient }, accessToken);
}

// 出店を申し込む(SCR-076。Issue #434)。ログインしている人がいない処理のため、シークレットキーで呼ぶ(AUTH-041)。
// 入口は、人のブラウザからの送信かを確かめてから呼ぶ(AUTH-042)。
export function submitShopApplication(
  input: applications.ShopApplicationInput,
): Promise<applications.SubmitShopApplicationResult> {
  return applications.submitShopApplication({ db: createAdminClient() }, input);
}

// まだ対応していない出店の申し込みの一覧(SCR-077)。
export function listOpenShopApplications(
  accessToken: string,
): Promise<applications.OpenShopApplication[]> {
  return applications.listOpenShopApplications(
    { createUserClient },
    accessToken,
  );
}

// 対応した出店の申し込みの一覧(SCR-077)。
export function listHandledShopApplications(
  accessToken: string,
): Promise<applications.HandledShopApplication[]> {
  return applications.listHandledShopApplications(
    { createUserClient },
    accessToken,
  );
}

// 管理者のダッシュボード(SCR-046)に示す、まだ対応していない出店の申し込みの数(FR-136)。
export function countOpenShopApplications(
  accessToken: string,
): Promise<number> {
  return applications.countOpenShopApplications(
    { createUserClient },
    accessToken,
  );
}

// 出店を申し込んだ人に、招待を送る(SCR-077。FR-001)。
export function inviteShopApplicant(
  accessToken: string,
  applicationId: string,
): Promise<applications.InviteApplicantResult> {
  return applications.inviteShopApplicant(
    createInvitationDeps(),
    accessToken,
    applicationId,
  );
}

// 出店を申し込んだ人を招待しないことを記録する(SCR-077)。
export function declineShopApplication(
  accessToken: string,
  applicationId: string,
): Promise<applications.DeclineApplicationResult> {
  return applications.declineShopApplication(
    { db: createAdminClient(), getSignedInAccount },
    accessToken,
    applicationId,
  );
}

// 残す期間を過ぎた出店の申し込みを削除する(OPS-052)。1日1回の処理が呼ぶ。
export function deleteExpiredShopApplications(): Promise<number> {
  return applications.deleteExpiredShopApplications({
    db: createAdminClient(),
  });
}

// 生産者の一覧(SCR-047。FR-196)。役割が外れた生産者を含む。
export function listProducers(
  accessToken: string,
): Promise<management.ProducerSummary[]> {
  return management.listProducers({ createUserClient }, accessToken);
}

// 管理者のダッシュボード(SCR-046)に示す、Stripe が支払いの受け付けを止めている生産者の数(FR-136)。
export function countPaymentsStoppedProducers(
  accessToken: string,
): Promise<number> {
  return management.countPaymentsStoppedProducers(
    { createUserClient },
    accessToken,
  );
}

// 管理者のダッシュボード(SCR-046)に示す、ページの修正の報告があった生産者の数(FR-136)。
export function countPageFixReportedProducers(
  accessToken: string,
): Promise<number> {
  return management.countPageFixReportedProducers(
    { createUserClient },
    accessToken,
  );
}

// 生産者の詳細(SCR-048。FR-196、FR-279)。記録にない生産者には null を返す。
export function getProducerDetail(
  accessToken: string,
  producerId: string,
): Promise<management.ProducerDetail | null> {
  return management.getProducerDetail(
    { createUserClient },
    accessToken,
    producerId,
  );
}

// 生産者のアプリケーション手数料の率を変え、変えた記録を残す(SCR-048。FR-015、FR-279)。
// 率は、画面に入れられた文字のまま渡す。
export function changeProducerFeeRate(
  accessToken: string,
  producerId: string,
  percentInput: string,
): Promise<management.ChangeFeeRateResult> {
  return management.changeFeeRate(
    { db: createAdminClient(), createUserClient, getSignedInAccount },
    accessToken,
    producerId,
    percentInput,
  );
}

function createReadDeps(): recipients.ProducerReadDeps {
  return {
    db: createAdminClient(),
    expiringLinkUrl,
    getMemberRecipient,
    now: () => new Date(),
  };
}

// 生産者の招待のメールの宛先(IF-057、IF-090)。「知らせ」が、送るときに呼ぶ。
export function getProducerInvitationRecipient(linkId: string) {
  return recipients.getProducerInvitationRecipient(createReadDeps(), linkId);
}

// Stripe の求めと、受け付けが止まった知らせ(IF-083)の宛先と中身(IF-057)。「知らせ」が、送るときに呼ぶ。
export function getProducerStripeNoticeRecipient(notificationId: string) {
  return recipients.getProducerStripeNoticeRecipient(
    createReadDeps(),
    notificationId,
  );
}

// 生産者のページの公開停止と、解除した通知(IF-111)の宛先と中身(IF-057)。「通知」が、送るときに呼ぶ。
export function getProducerPageHideNoticeRecipient(notificationId: string) {
  return recipients.getProducerPageHideNoticeRecipient(
    createReadDeps(),
    notificationId,
  );
}

// 生産者のページの公開停止で、修正が済んでいないことを伝える通知(IF-113)の宛先と中身(IF-057)。「通知」が、送るときに呼ぶ。
export function getProducerPageHideUnresolvedRecipient(notificationId: string) {
  return recipients.getProducerPageHideUnresolvedRecipient(
    createReadDeps(),
    notificationId,
  );
}

// 生産者に送る通知の宛先(IF-057)。ほかのモジュールが持つ通知(商品の公開停止と、解除した通知。IF-082)が、宛先を読むのに使う。
export function getProducerRecipient(producerId: string) {
  return recipients.getProducerRecipient(createReadDeps(), producerId);
}

function createPageHideDeps(): pageHide.PageHideDeps {
  return {
    db: createAdminClient(),
    createUserClient,
    getSignedInAccount,
    replaceHiddenPhotos: (producerId) =>
      pagePhotos.replaceHiddenPagePhotos(
        { db: createAdminClient(), newId: randomUUID },
        producerId,
      ),
  };
}

// 管理者が公開停止にしたページの画像のうち、置き換えが終わっていないものを置き換える(OPS-051)。5分ごとの処理が呼ぶ。
export function replaceHiddenProducerPagePhotos() {
  return pagePhotos.replaceHiddenPagePhotos({
    db: createAdminClient(),
    newId: randomUUID,
  });
}

// 管理者が、理由を入れて、生産者のページを公開停止にする(SCR-048。FR-300〜FR-302、FR-307)。理由は、画面に入れられた文字のまま渡す。
export function hideProducerPage(
  accessToken: string,
  producerId: string,
  reason: string,
): Promise<pageHide.HidePageResult> {
  return pageHide.hidePage(
    createPageHideDeps(),
    accessToken,
    producerId,
    reason,
  );
}

// 管理者が、理由を入れて、生産者のページの公開停止を1件、解除する(SCR-048。FR-304〜FR-307)。
// hideRecordId は、解除のページが示していた公開停止の記録の id(listProducerPageOpenHides の recordId)である。
export function unhideProducerPage(
  accessToken: string,
  producerId: string,
  hideRecordId: string,
  reason: string,
): Promise<pageHide.UnhidePageResult> {
  return pageHide.unhidePage(
    createPageHideDeps(),
    accessToken,
    producerId,
    hideRecordId,
    reason,
  );
}

// 管理者が、生産者のページの、解除されていない公開停止(理由、日時、記録の id)を、公開停止にした順に読む(SCR-048)。
export function listProducerPageOpenHides(
  accessToken: string,
  producerId: string,
): Promise<pageHide.PageHide[]> {
  return pageHide.listPageOpenHides(
    { createUserClient },
    accessToken,
    producerId,
  );
}

// 生産者のページの公開停止の記録(SCR-048、SCR-007。FR-307)。管理者だけが読める。
export function listProducerPageHideRecords(
  accessToken: string,
  producerId: string,
): Promise<pageHide.PageHideRecord[]> {
  return pageHide.listPageHideRecords(
    { createUserClient },
    accessToken,
    producerId,
  );
}

// 生産者が、自分のページの、解除されていない公開停止(理由と日時)を読む(SCR-039)。記録がないときは、空の一覧を返す。
export function listOwnProducerPageOpenHides(owner: {
  accessToken: string;
  producerId: string;
}): Promise<pageHide.OwnPageHide[]> {
  return pageHide.listOwnPageOpenHides({ createUserClient }, owner);
}

// 生産者が、自分の公開停止のページの修正を、管理者に報告する(SCR-039。FR-355)。
// shownHideIds は、生産者の情報の画面が示していた公開停止の記録の id(listOwnProducerPageOpenHides の recordId)である。
export function reportProducerPageHideFix(
  accessToken: string,
  shownHideIds: string[],
): Promise<pageHide.ReportPageHideFixResult> {
  return pageHide.reportPageHideFix(
    { createUserClient },
    accessToken,
    shownHideIds,
  );
}

// 管理者が、生産者のページの公開停止の1件について、修正が済んでいないことを、生産者に伝える(SCR-048。FR-356)。
// hideRecordId と fixReportedAt は、内容を入れるページが示していた値(listProducerPageOpenHides の recordId と fixReportedAt)である。
export function sendProducerPageHideUnresolved(
  accessToken: string,
  producerId: string,
  hideRecordId: string,
  fixReportedAt: string,
  body: string,
): Promise<pageHide.SendPageHideUnresolvedResult> {
  return pageHide.sendPageHideUnresolved(
    createPageHideDeps(),
    accessToken,
    producerId,
    hideRecordId,
    fixReportedAt,
    body,
  );
}

function createConsentDeps(): consent.ConsentDeps {
  return {
    db: createAdminClient(),
    expiringLinkTokenHash,
    createInvitedAccount,
    deleteInvitedAccount,
    issueExpiringLink,
    newId: randomUUID,
  };
}

// ログインしている会員が、役割が外れていない生産者かを返す。退会の画面(SCR-031)で、退会できないことを先に示すため(TRN-041)と、
// 注文の履歴(SCR-029)で、生産者の画面へのリンクを示すため(FR-148)に使う。その人のログインの状態で読む(AUTH-040)。
// 退会できるかを最後に決めるのは、退会の書き込みのデータベースの関数である。
export async function isActiveProducerMember(
  member: LoggedInMember,
): Promise<boolean> {
  return (
    (await screen.getProducerScreenState({ createUserClient }, member)) !== null
  );
}

// 招待を受ける画面(SCR-032)を開いたときに、リンクの状態を返す。何も変えない(AUTH-017)。
export function checkProducerInvitationLink(
  token: string,
): Promise<consent.InvitationLinkCheck> {
  return consent.checkInvitationLink(createConsentDeps(), token);
}

// 招待に同意する(SCR-032。TRN-034、FR-002、FR-003)。入口は、パスワードの長さを確かめてから呼ぶ(checkPassword)。
export function acceptProducerInvitation(
  token: string,
  input: consent.ConsentInput,
): Promise<consent.ConsentResult> {
  return consent.acceptInvitation(createConsentDeps(), token, input);
}

// 期限の過ぎたリンクのページから、新しいリンクを送らせる(SCR-032。FR-229)。
// 入口は、人のブラウザからの送信かを確かめてから呼ぶ(AUTH-044)。
export function reissueProducerInvitationLink(
  token: string,
): Promise<consent.ReissueResult> {
  return consent.reissueInvitationLink(createConsentDeps(), token);
}

function createStripeAccountDeps(): stripeAccount.StripeAccountDeps {
  return {
    db: createAdminClient(),
    createStripeGateway: () => createStripeGateway(),
    siteUrl: requireEnv("SITE_URL"),
    appEnv: process.env.APP_ENV,
    newId: randomUUID,
  };
}

// 招待に同意した生産者の Stripe のアカウントを作り、ID を記録する(IF-009、TRN-034)。
// 同意の入口が、応答を返したあとに呼ぶ。作れなかったときは、1時間ごとの処理が作り直す。
export function createProducerStripeAccount(
  producerId: string,
): Promise<stripeAccount.StripeAccountResult> {
  return stripeAccount.createPendingStripeAccounts(createStripeAccountDeps(), {
    producerId,
  });
}

// Stripe のアカウントがまだない生産者に、Stripe のアカウントを作り直す(IF-009、OPS-050)。1時間ごとの処理が呼ぶ。
export function createPendingProducerStripeAccounts(): Promise<stripeAccount.StripeAccountResult> {
  return stripeAccount.createPendingStripeAccounts(createStripeAccountDeps());
}

function createStripeAccountStateDeps(): stripeAccountState.StripeAccountStateDeps {
  return {
    db: createAdminClient(),
    createStripeGateway: () => createStripeGateway(),
    newId: randomUUID,
  };
}

// Stripe の知らせ(IF-053)が指すアカウントの生産者を読み直し、状態を合わせる。Stripe の知らせの入口が、署名を確かめたあとに呼ぶ。
// notified のときは、入口が、返した id で知らせを送る。
export function syncProducerStripeAccountByAccountId(
  accountId: string,
): Promise<stripeAccountState.SyncResult> {
  return stripeAccountState.syncStripeAccountStateByAccountId(
    createStripeAccountStateDeps(),
    accountId,
  );
}

// 生産者の Stripe のアカウントの、1日1回の突き合わせ(OPS-041、IF-047)。1日1回の処理の入口が呼び、返した id で知らせを送る。
export function checkProducerStripeAccounts(): Promise<stripeAccountState.CheckResult> {
  return stripeAccountState.checkStripeAccountStates(
    createStripeAccountStateDeps(),
  );
}

// ログインしている会員の、生産者の状態を返す。生産者の役割がない、または外れた会員には null を返す。
// 生産者の画面のページが、表示のたびに呼ぶ(AUTH-030)。その人のログインの状態で読む(AUTH-040)。
export function getProducerScreenState(
  member: LoggedInMember,
): Promise<screen.ProducerScreenState | null> {
  return screen.getProducerScreenState({ createUserClient }, member);
}

// 森びとの、今のアプリケーション手数料の率を返す(商品の登録の画面。FR-320)。
export function getOwnApplicationFeePercent(
  member: Pick<LoggedInMember, "memberId" | "accessToken">,
): Promise<number | null> {
  return screen.getOwnApplicationFeePercent({ createUserClient }, member);
}

// 生産者の画面の、そのページで使う部品を使う許可を作る(IF-020)。部品の許可の入口が、許可を作るたびに呼ぶ。
export function createProducerScreenSession(
  member: LoggedInMember,
  producerScreen: ProducerScreen,
): Promise<screen.ProducerScreenSessionResult> {
  return screen.createProducerScreenSession(
    {
      createUserClient,
      createStripeGateway: () => createStripeGateway(),
    },
    member,
    producerScreen,
  );
}

// 生産者の公開の情報(表示名、特定商取引法に基づく表記、発送元の都道府県)を、その人のログインの状態で読む
// (AUTH-040)。生産者の情報の画面(SCR-039)と、管理者の生産者の詳細(SCR-048)が呼ぶ。読めないときは null を返す。
export function getProducerProfile(
  accessToken: string,
  producerId: string,
): Promise<profile.ProducerProfile | null> {
  return profile.getProducerProfile(
    { createUserClient },
    accessToken,
    producerId,
  );
}

// 生産者の公開の情報を、ログインしていない人の立場で読む。生産者のページ(SCR-010)と、特定商取引法に基づく表記の
// ページ(SCR-011)が呼ぶ。管理用の鍵は使わない。役割が外れた生産者と、記録にない生産者には null を返す(FR-163)。
export function getPublicProducerProfile(
  producerId: string,
): Promise<profile.ProducerProfile | null> {
  return profile.getPublicProducerProfile({ createPublicClient }, producerId);
}

// 商品のカードと商品ページに示す、森びとの名前と、送料を求めるための発送元を、まとめて読む(SCR-008、SCR-009)。
// ログインしていない人の立場で読む。役割が外れた森びとは入らない(FR-163)。
export function listPublicProducerSellers(
  producerIds: readonly string[],
): Promise<Map<string, profile.PublicProducerSeller>> {
  return profile.listPublicProducerSellers({ createPublicClient }, producerIds);
}

// 店の休み(定休日と、今日からあとの臨時の休み)を読む(Issue #509)。だれが読んでも同じため、ログインしていない人の立場で読む。
export function getShopClosures(
  producerId: string,
): Promise<shopClosures.ShopClosures> {
  return shopClosures.getShopClosures(
    { createPublicClient, now: () => new Date() },
    producerId,
  );
}

// 森びとが、自分の店の休みを保存する(SCR-039)。
export function saveShopClosures(
  accessToken: string,
  input: shopClosures.ShopClosuresInput,
): Promise<shopClosures.SaveShopClosuresResult> {
  return shopClosures.saveShopClosures(
    { createUserClient, now: () => new Date() },
    accessToken,
    input,
  );
}

// ページを公開している森びとを、日替わりの順に、ログインしていない人の立場で読む(森びとの一覧 SCR-063。FR-296)。
export function listPublicProducers(query: {
  limit: number;
  offset?: number;
}): Promise<publicList.PublicProducersPage> {
  return publicList.listPublicProducers({ createPublicClient }, query);
}

// ページを公開している森びとを、役割が付いた日時の新しい順に読む(SCR-076。Issue #434)。
export function listNewestPublicProducers(
  limit: number,
): Promise<publicList.PublicProducerSummary[]> {
  return publicList.listNewestPublicProducers({ createPublicClient }, limit);
}

// 森びとを、検索の言葉で探す(SCR-064。FR-297)。ログインしていない人の立場で読む。探す対象は、森びとの一覧に出ている森びとだけである。
export function searchPublicProducers(query: {
  keyword: string;
  limit: number;
  offset?: number;
}): Promise<publicList.PublicProducersPage> {
  return publicList.searchPublicProducers({ createPublicClient }, query);
}

// 特定商取引法に基づく表記を保存する(SCR-039。FR-012)。入口は、validateLegalNotice で確かめてから呼ぶ。
export function saveProducerLegalNotice(
  accessToken: string,
  value: profile.LegalNotice,
): Promise<profile.SaveProfileResult> {
  return profile.saveLegalNotice({ createUserClient }, accessToken, value);
}

// 生産者のページの情報を、その人のログインの状態で読む。生産者の情報の画面(SCR-039)と、管理者の生産者の詳細(SCR-048)が呼ぶ。
export function getProducerPage(
  accessToken: string,
  producerId: string,
): Promise<page.ProducerPage | null> {
  return page.getProducerPage({ createUserClient }, accessToken, producerId);
}

// 公開している生産者のページの情報を、ログインしていない人の立場で読む(SCR-010)。公開していないページには null を返す(FR-294)。
export function getPublicProducerPage(
  producerId: string,
): Promise<page.ProducerPage | null> {
  return page.getPublicProducerPage({ createPublicClient }, producerId);
}

// 生産者が、自分のページを公開する(SCR-039。FR-334)。
export function publishProducerPage(
  accessToken: string,
): Promise<page.PublishPageResult> {
  return page.publishPage({ createUserClient }, accessToken);
}

// 生産者が、公開中の自分のページを、準備中に戻す(SCR-039。FR-335)。
export function unpublishProducerPage(
  accessToken: string,
): Promise<page.UnpublishPageResult> {
  return page.unpublishPage({ createUserClient }, accessToken);
}

// プロフィールを保存する(SCR-039。FR-014、FR-289、FR-290、FR-332)。入口は、validatePage で確かめてから呼ぶ。
export function saveProducerPage(
  accessToken: string,
  value: page.PageValue,
): Promise<page.SavePageResult> {
  return page.savePage({ createUserClient }, accessToken, value);
}

// 店の情報と、SNS とウェブサイトのリンクを保存する(SCR-039。FR-292、FR-293)。入口は、validateShop で確かめてから呼ぶ。
export function saveProducerShop(
  accessToken: string,
  value: page.ShopValue,
): Promise<page.SavePageResult> {
  return page.saveShop({ createUserClient }, accessToken, value);
}

// 生産者のページの画像を1枚送るための URL を出す(FR-289、FR-290、SYS-025)。その人のログインの状態で出すため、自分の画像だけを送れる。
export function createProducerPhotoUpload(owner: {
  accessToken: string;
  producerId: string;
}) {
  return pagePhotos.createProducerPhotoUpload({ createUserClient }, owner);
}

// 生産者のページの画像の URL。だれでも見られる。
export function producerPhotoUrl(path: string): string {
  return pagePhotos.producerPhotoUrl(requireEnv("SUPABASE_URL"), path);
}

// どの生産者のページにも使われていない画像を消す(OPS-043)。1日1回の処理が呼ぶ。
export function deleteUnusedProducerPhotos() {
  return pagePhotos.deleteUnusedProducerPhotos({ db: createAdminClient() });
}

// 発送元の都道府県を保存する(SCR-039。FR-028)。入口は、validateShippingOrigin で確かめてから呼ぶ。
export function saveProducerShippingOrigin(
  accessToken: string,
  prefectureCode: number,
): Promise<profile.SaveProfileResult> {
  return profile.saveShippingOrigin(
    { createUserClient },
    accessToken,
    prefectureCode,
  );
}

// 掛売り契約の有無を保存する(SCR-039。FR-286)。入口は、validateYamatoCreditContract で確かめてから呼ぶ。
export function saveProducerYamatoCreditContract(
  accessToken: string,
  hasContract: boolean,
): Promise<profile.SaveProfileResult> {
  return profile.saveYamatoCreditContract(
    { createUserClient },
    accessToken,
    hasContract,
  );
}

// まだ表記を保存していない生産者の、入力欄の最初の値を、生産者が Stripe に登録した情報から作る(SCR-039。FR-282、IF-110)。
// 入力欄に入れるだけで、保存も公開もしない。Stripe のアカウントがないときと、Stripe から読めなかったときは、空の値を返す。
export function getProducerLegalNoticeDefaults(
  stripeAccountId: string | null,
): Promise<profile.LegalNoticeInput> {
  return profile.readLegalNoticeDefaults(
    { createStripeGateway: () => createStripeGateway() },
    stripeAccountId,
  );
}

// 自分の紹介の記事を、ページに並べる順に読む(SCR-039 の記事の画面。FR-291)。その人のログインの状態で読み、生産者の id でも絞る。
export function listOwnPageArticles(
  owner: pageArticles.ArticleOwner,
): Promise<pageArticles.PageArticle[]> {
  return pageArticles.listOwnArticles({ createUserClient }, owner);
}

// 管理者が、生産者の紹介の記事を、ページに並べる順に読む(SCR-048 から開く、ページの内容の確かめ)。
// その人のセッションで読むため、管理者でない人には、公開しているページの記事だけが返る(行ごとの決まり)。
export function listProducerPageArticles(
  accessToken: string,
  producerId: string,
): Promise<pageArticles.PageArticle[]> {
  return pageArticles.listOwnArticles(
    { createUserClient },
    { accessToken, producerId },
  );
}

// 自分の紹介の記事を1件読む(記事を直す画面)。自分の記事にないときは null を返す。
export function getOwnPageArticle(
  owner: pageArticles.ArticleOwner,
  articleId: string,
): Promise<pageArticles.PageArticle | null> {
  return pageArticles.getOwnArticle({ createUserClient }, owner, articleId);
}

// 公開している生産者のページの紹介の記事を、ログインしていない人の立場で読む(SCR-010。FR-295)。
// 公開していないページの記事は、空で返る(FR-294)。
export function listPublicPageArticles(
  producerId: string,
): Promise<pageArticles.PageArticle[]> {
  return pageArticles.listPublicArticles({ createPublicClient }, producerId);
}

// 紹介の記事を登録する(FR-291)。入口は、validateArticle で確かめてから呼ぶ。
export function createProducerPageArticle(
  accessToken: string,
  value: pageArticles.ArticleValue,
): Promise<pageArticles.SaveArticleResult> {
  return pageArticles.createArticle({ createUserClient }, accessToken, value);
}

// 紹介の記事を更新する(FR-291)。入口は、validateArticle で確かめてから呼ぶ。
export function updateProducerPageArticle(
  accessToken: string,
  articleId: string,
  value: pageArticles.ArticleValue,
): Promise<pageArticles.SaveArticleResult> {
  return pageArticles.updateArticle(
    { createUserClient },
    accessToken,
    articleId,
    value,
  );
}

// 紹介の記事を削除する(FR-291)。
export function deleteProducerPageArticle(
  accessToken: string,
  articleId: string,
): Promise<pageArticles.DeleteArticleResult> {
  return pageArticles.deleteArticle(
    { createUserClient },
    accessToken,
    articleId,
  );
}

// 紹介の記事を、並びの position 番目(1 から数える)に動かす(FR-291)。
export function moveProducerPageArticle(
  accessToken: string,
  articleId: string,
  position: number,
): Promise<pageArticles.MoveArticleResult> {
  return pageArticles.moveArticle(
    { createUserClient },
    accessToken,
    articleId,
    position,
  );
}
