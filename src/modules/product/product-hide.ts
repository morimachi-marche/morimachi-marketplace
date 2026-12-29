import type { SupabaseClient } from "@supabase/supabase-js";

import { normalizeNewlines } from "@/lib/newlines";
import type { Database } from "@/lib/supabase/database.types";
import { characterLength } from "@/lib/text-length";
import type { SignedInAccount } from "@/modules/account";

// 管理者が、商品を公開停止にし、公開停止を解除する(SCR-049。FR-177〜FR-184、FR-203、FR-221、FR-224。基本設計書の TRN-048)。
// 作りは、生産者のページの公開停止(src/modules/producer/page-hide.ts)にそろえる。
// Next.js のアプリが、この画面がログインを終えた管理者かを確かめてから(AUTH-030)、シークレットキーでデータベースの関数を呼ぶ(AUTH-041)。
// データベースの関数も、この画面のセッションが、外されていない管理者かを、もう一度確かめる(SYS-018)。
// 片方の確かめに誤りがあっても、管理者でない人に、公開停止にさせず、解除させないためである(NFR-011)。
// 状態の変更、公開停止の記録(ENT-012)、通知(IF-082)は、関数1つの書き込みで変える(SYS-022)。

type Db = SupabaseClient<Database>;

export type ProductHideDeps = {
  db: Db;
  createUserClient: (accessToken: string) => Db;
  getSignedInAccount: (accessToken: string) => Promise<SignedInAccount | null>;
  // 公開停止にした商品の写真を、前の URL で読めなくする(photos.ts の replaceHiddenProductPhotos)。
  replaceHiddenPhotos: (productId: string) => Promise<unknown>;
};

// 理由の長さの上限。データベースの表の決まり(product_hide_records_reason_check)と同じにする(SYS-017)。
// 理由は、通知のメールにそのまま入る。
export const PRODUCT_HIDE_REASON_MAX_LENGTH = 500;

// 画面に入れられた理由を、保存する形に直す。前後の空白を除き、改行を LF にそろえる(ブラウザは、送るときに CRLF に変える)。
// 空のときと、上限を超えるときは、null を返す。
export function normalizeProductHideReason(input: string): string | null {
  const reason = normalizeNewlines(input).trim();
  return reason.length > 0 &&
    characterLength(reason) <= PRODUCT_HIDE_REASON_MAX_LENGTH
    ? reason
    : null;
}

// 公開停止にした結果、解除した結果。公開停止は、問題1件ごとの記録で、1つの商品が、同時に複数持てる(Issue #492)。
// hidden: 公開停止にした。hide_added: 公開停止の商品に、別の理由の公開停止を追加した。
// unhidden: 1件を解除し、解除されていない公開停止がなくなった(商品は、表示に戻る)。
// unhidden_one: 1件を解除したが、ほかの公開停止が残っている(商品は、表示に戻らない)。
// この4つでは、notificationIds の通知(IF-082)を、応答のあとに送る。役割が外れた生産者の商品の公開停止を解除したときは、空である(FR-224)。
// duplicate_reason: 同じ理由の、解除されていない公開停止があるため、何も変えなかった(続けて2回送られたとき)。
// not_hidden: 公開停止でないため、何も変えなかった。
// already_unhidden: その公開停止は、すでに解除されているため、何も変えなかった。
// invalid_reason: 理由が空か、長すぎる。
// not_found: 記録にない商品。not_published: 公開した商品でない(下書きと、森びとが非公開にした商品は、お客さんに見えないため、公開停止にしない)。
// removed: 役割が外れた生産者の商品は開けないため、公開停止にしなかった。
// not_signed_in: この画面は、ログインを終えた管理者のセッションではない。
export type HideProductResult =
  | { status: "hidden" | "hide_added"; notificationIds: string[] }
  | {
      status:
        | "duplicate_reason"
        | "invalid_reason"
        | "not_found"
        | "not_published"
        | "removed"
        | "not_signed_in";
    };

export type UnhideProductResult =
  | { status: "unhidden" | "unhidden_one"; notificationIds: string[] }
  | {
      status:
        | "not_hidden"
        | "already_unhidden"
        | "invalid_reason"
        | "not_found"
        | "not_signed_in";
    };

// 解除するときは、解除する「公開停止にした」記録(ENT-012)の id を渡す。
type Operation =
  | { name: "product_admin_hide" }
  | { name: "product_admin_unhide"; hideRecordId: string };

// 2つの操作に共通の、確かめと呼び出し。理由は、画面に入れられた文字のまま受け取り、ここで形を直す。
async function callOperation(
  deps: Pick<ProductHideDeps, "db" | "getSignedInAccount">,
  operation: Operation,
  accessToken: string,
  productId: string,
  reasonInput: string,
): Promise<
  | { status: "not_signed_in" | "invalid_reason" | "not_found" }
  | { status: "called"; result: string | null; notificationIds: string[] }
> {
  const account = await deps.getSignedInAccount(accessToken);
  if (account?.accountKind !== "admin") {
    return { status: "not_signed_in" };
  }
  // 商品の id は、フォームから受け取る。形の違う値は、データベースが誤りを返すため、先に除く。
  if (!UUID_PATTERN.test(productId)) {
    return { status: "not_found" };
  }
  const reason = normalizeProductHideReason(reasonInput);
  if (reason === null) {
    return { status: "invalid_reason" };
  }

  const args = {
    p_session_id: account.sessionId,
    p_auth_user_id: account.authUserId,
    p_product_id: productId,
    p_reason: reason,
  };
  const { data, error } =
    operation.name === "product_admin_unhide"
      ? await deps.db.rpc(operation.name, {
          ...args,
          p_hide_record_id: operation.hideRecordId,
        })
      : await deps.db.rpc(operation.name, args);
  if (error) {
    throw error;
  }
  if (data.status === "rejected") {
    return { status: "not_signed_in" };
  }
  return {
    status: "called",
    result: data.status,
    notificationIds: data.notification_ids ?? [],
  };
}

// 商品を公開停止にする。公開停止の商品には、別の理由の公開停止を追加する(FR-177、FR-178、FR-180、FR-184)。
// オーナーとスタッフの両方が使える。
// 公開停止にしたあと、続けて、写真を前の URL で読めなくする(FR-178)。追加のときは、公開されていたことがある写真は、
// すでに置き換えてあるため、行わない。この処理が失敗しても、公開停止にした結果は変えない。
// 商品は、すでに一覧と商品ページに出ておらず、残った写真は、5分ごとの処理が置き換える(OPS-051)。
export async function hideProduct(
  deps: Pick<
    ProductHideDeps,
    "db" | "getSignedInAccount" | "replaceHiddenPhotos"
  >,
  accessToken: string,
  productId: string,
  reasonInput: string,
): Promise<HideProductResult> {
  const called = await callOperation(
    deps,
    { name: "product_admin_hide" },
    accessToken,
    productId,
    reasonInput,
  );
  if (called.status !== "called") {
    return called;
  }
  switch (called.result) {
    case "hidden":
      try {
        await deps.replaceHiddenPhotos(productId);
      } catch (error) {
        console.error(
          `公開停止にした商品の写真を置き換えられなかった(商品 ${productId})`,
          error,
        );
      }
      return { status: "hidden", notificationIds: called.notificationIds };
    case "hide_added":
      return { status: "hide_added", notificationIds: called.notificationIds };
    case "duplicate_reason":
    case "invalid_reason":
    case "not_found":
    case "not_published":
    case "removed":
      return { status: called.result };
    default:
      throw new Error(
        `商品を公開停止にした結果が分かりません: ${called.result}`,
      );
  }
}

// 商品の公開停止を1件、解除する(FR-183、FR-184、FR-203、FR-221、FR-224)。オーナーとスタッフの両方が使える。
// hideRecordId は、解除のページが示していた「公開停止にした」記録の id である(listProductOpenHides で読んだ値を、フォームで受け取る)。
// 解除するのは、その1件だけで、ほかの公開停止は残る。管理者が確認した問題と、解除される問題を、同じにするためである(FR-203)。
// その公開停止が、すでに解除されているときは、何も変えない(already_unhidden)。
export async function unhideProduct(
  deps: Pick<ProductHideDeps, "db" | "getSignedInAccount">,
  accessToken: string,
  productId: string,
  hideRecordId: string,
  reasonInput: string,
): Promise<UnhideProductResult> {
  // 記録の id は、フォームから受け取る。形の違う値は、データベースが誤りを返すため、ない記録の id に置き換える
  // (データベースの関数が、ログインの状態、理由、商品を確かめたあとに、already_unhidden を返す)。
  const called = await callOperation(
    deps,
    {
      name: "product_admin_unhide",
      hideRecordId: UUID_PATTERN.test(hideRecordId)
        ? hideRecordId
        : MISSING_RECORD_ID,
    },
    accessToken,
    productId,
    reasonInput,
  );
  if (called.status !== "called") {
    return called;
  }
  switch (called.result) {
    case "unhidden":
    case "unhidden_one":
      return {
        status: called.result,
        notificationIds: called.notificationIds,
      };
    case "not_hidden":
    case "already_unhidden":
    case "invalid_reason":
    case "not_found":
      return { status: called.result };
    default:
      throw new Error(
        `商品の公開停止を解除した結果が分かりません: ${called.result}`,
      );
  }
}

export type ProductHideAction = "hidden" | "unhidden";

function toAction(value: string): ProductHideAction {
  if (value !== "hidden" && value !== "unhidden") {
    throw new Error(`公開停止の記録の操作が分かりません: ${value}`);
  }
  return value;
}

// 公開停止の記録(ENT-012)の1件。changedByEmail は、操作した管理者のアカウントが消えているときは null である。
// hiddenRecordId は、解除の記録が指す、解除した「公開停止にした」記録の id である(「公開停止にした」記録では null)。
export type ProductHideRecord = {
  recordId: string;
  hiddenRecordId: string | null;
  changedAt: string;
  action: ProductHideAction;
  reason: string;
  changedByEmail: string | null;
};

// 商品の公開停止の記録を、新しい順に返す(SCR-049、SCR-007。FR-184)。
// その人のセッションでデータベースを呼ぶ(AUTH-040)。ログインを終えた管理者でないときは、空の一覧になる。
export async function listProductHideRecords(
  deps: Pick<ProductHideDeps, "createUserClient">,
  accessToken: string,
  productId: string,
): Promise<ProductHideRecord[]> {
  if (!UUID_PATTERN.test(productId)) {
    return [];
  }
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("product_admin_list_hide_records", { p_product_id: productId });
  if (error) {
    throw error;
  }
  return data.map((row) => ({
    recordId: row.id,
    hiddenRecordId: (row.hidden_record_id as string | null) ?? null,
    changedAt: row.changed_at,
    action: toAction(row.action),
    reason: row.reason,
    // データベースの関数が返す表の列は、型では空でないものとして作られる。空のことがある列を、null として扱う。
    changedByEmail: (row.changed_by_email as string | null) ?? null,
  }));
}

// 解除されていない公開停止の1件(まだ解除されていない「公開停止にした」記録。ENT-012)。recordId は、解除するときに渡す。
export type ProductHide = {
  recordId: string;
  reason: string;
  hiddenAt: string;
  // 生産者が修正を報告し、管理者がまだ答えていないときの、報告した日時。ないときは null(Issue #478)。
  fixReportedAt: string | null;
  // 管理者が、修正が済んでいないことを最後に伝えたときの、内容と日時。ないときは null。
  unresolvedNote: { body: string; sentAt: string } | null;
};

// 管理者が、商品の、解除されていない公開停止を読む(SCR-049 の、商品の詳細、解除のページ、「商品管理」のページ)。
// 商品の id ごとに、公開停止にした順に返す。公開停止でない商品は、返す値に入らない。
// その人のセッションでデータベースを呼ぶ(AUTH-040)。ログインを終えた管理者でないときは、空になる。
export async function listProductOpenHides(
  deps: Pick<ProductHideDeps, "createUserClient">,
  accessToken: string,
  productIds: string[],
): Promise<Map<string, ProductHide[]>> {
  const ids = productIds.filter((id) => UUID_PATTERN.test(id));
  const hides = new Map<string, ProductHide[]>();
  if (ids.length === 0) {
    return hides;
  }
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("product_admin_list_open_hides", { p_product_ids: ids });
  if (error) {
    throw error;
  }
  for (const row of data) {
    const list = hides.get(row.product_id) ?? [];
    list.push({
      recordId: row.id,
      reason: row.reason,
      hiddenAt: row.changed_at,
      // データベースの関数が返す表の列は、型では空でないものとして作られる。空のことがある列を、null として扱う。
      fixReportedAt: (row.fix_reported_at as string | null) ?? null,
      unresolvedNote: toUnresolvedNote(
        row.unresolved_body as string | null,
        row.unresolved_sent_at as string | null,
      ),
    });
    hides.set(row.product_id, list);
  }
  return hides;
}

function toUnresolvedNote(
  body: string | null,
  sentAt: string | null,
): { body: string; sentAt: string } | null {
  return body != null && sentAt != null ? { body, sentAt } : null;
}

// 生産者に示す、解除されていない公開停止の1件(SCR-037、SCR-038)。
export type OwnProductHide = ProductHide;

// 生産者が、自分の公開停止の商品の、解除されていない公開停止を読む(SCR-037、SCR-038。FR-180)。
// その人のセッションで読み、生産者の id でも絞る。商品の id ごとに、公開停止にした順に返す。記録がない商品は、返す値に入らない。
// 商品が公開停止かどうかは、商品(Product、ProductSummary の hiddenAt)で確かめ、公開停止の商品の id だけを渡す。
export async function listOwnProductOpenHides(
  deps: Pick<ProductHideDeps, "createUserClient">,
  owner: { accessToken: string; producerId: string },
  productIds: string[],
): Promise<Map<string, OwnProductHide[]>> {
  const ids = productIds.filter((id) => UUID_PATTERN.test(id));
  const hides = new Map<string, OwnProductHide[]>();
  if (ids.length === 0) {
    return hides;
  }
  const db = deps.createUserClient(owner.accessToken);
  const { data, error } = await db
    .from("product_hide_records")
    .select(
      "id, product_id, action, reason, changed_at, hidden_record_id, fix_reported_at",
    )
    .eq("producer_id", owner.producerId)
    .in("product_id", ids)
    .order("changed_at", { ascending: true });
  if (error) {
    throw error;
  }
  // 管理者が、修正が済んでいないことを伝えた記録(Issue #478)。公開停止の1件ごとに、最後に伝えた内容を示す。
  const notes = await db
    .from("product_hide_unresolved_notes")
    .select("hide_record_id, body, sent_at")
    .eq("producer_id", owner.producerId)
    .in("product_id", ids)
    .order("sent_at", { ascending: true });
  if (notes.error) {
    throw notes.error;
  }
  // 古い順に読むため、あとの記録で上書きされ、最後に伝えた内容が残る。
  const lastNotes = new Map(
    notes.data.map((note) => [
      note.hide_record_id,
      { body: note.body, sentAt: note.sent_at },
    ]),
  );
  // 解除の記録から指されていない「公開停止にした」記録が、解除されていない公開停止である。
  const unhidden = new Set(data.map((row) => row.hidden_record_id));
  for (const row of data) {
    if (row.action !== "hidden" || unhidden.has(row.id)) {
      continue;
    }
    const list = hides.get(row.product_id) ?? [];
    list.push({
      recordId: row.id,
      reason: row.reason,
      hiddenAt: row.changed_at,
      fixReportedAt: row.fix_reported_at,
      unresolvedNote: lastNotes.get(row.id) ?? null,
    });
    hides.set(row.product_id, list);
  }
  return hides;
}

// 生産者が、自分の公開停止の商品の修正を、管理者に報告した結果(FR-353)。
// reported: 報告した。not_hidden: 公開停止でないか、画面が示していた公開停止が、すべて解除されている。
// not_found: 自分の商品にない。not_producer: ログインを終えた、役割が外れていない生産者でない。
export type ReportProductHideFixResult =
  "reported" | "not_hidden" | "not_found" | "not_producer";

// 生産者が、自分の公開停止の商品の修正を、管理者に報告する(SCR-038。FR-353)。商品を保存したあとに呼ぶ。
// shownHideIds は、商品の更新の画面が示していた、解除されていない公開停止の記録の id である(フォームで受け取る)。
// 報告した日時は、そのうち、今も解除されていない公開停止にだけ残る。画面を開いたあとに追加された公開停止には、残らない
// (生産者が見ていない問題を、修正したと記録しないため)。形の違う id は、除く。
// その人のセッションでデータベースを呼ぶ。だれの商品かは、データベースが、ログインの状態から決める。
export async function reportProductHideFix(
  deps: Pick<ProductHideDeps, "createUserClient">,
  accessToken: string,
  productId: string,
  shownHideIds: string[],
): Promise<ReportProductHideFixResult> {
  if (!UUID_PATTERN.test(productId)) {
    return "not_found";
  }
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("product_report_hide_fix", {
      p_product_id: productId,
      p_shown_hide_ids: shownHideIds.filter((id) => UUID_PATTERN.test(id)),
    });
  if (error) {
    throw error;
  }
  switch (data) {
    case "reported":
    case "not_hidden":
    case "not_found":
    case "not_producer":
      return data;
    default:
      throw new Error(`修正を報告した結果が分かりません: ${data}`);
  }
}

// 管理者が、修正が済んでいないことを伝えた結果(FR-354)。
// sent: 伝えた。notificationIds の通知(IF-113)を、応答のあとに送る。
// already_unhidden: その公開停止は、すでに解除されている。not_reported: その公開停止に、修正の報告がない(すでに伝えたときを含む)。
// report_changed: 画面を開いたあとに、生産者が、もう一度報告した(確認していない修正に、済んでいないと答えない)。
// removed: 役割が外れた生産者の商品。invalid_body: 内容が空か、長すぎる。not_found: 記録にない商品。
// not_signed_in: この画面は、ログインを終えた管理者のセッションではない。
export type SendHideUnresolvedResult =
  | { status: "sent"; notificationIds: string[] }
  | {
      status:
        | "already_unhidden"
        | "not_reported"
        | "report_changed"
        | "removed"
        | "invalid_body"
        | "not_found"
        | "not_signed_in";
    };

// 管理者が、商品の公開停止の1件について、修正が済んでいないことを、生産者に伝える(SCR-049。FR-354)。公開停止は、解除しない。
// オーナーとスタッフの両方が使える。hideRecordId と fixReportedAt は、内容を入れるページが示していた、公開停止の記録の id と、
// 報告の日時である(listProductOpenHides で読んだ値を、フォームで受け取る)。内容の形は、公開停止の理由と同じである。
export async function sendProductHideUnresolved(
  deps: Pick<ProductHideDeps, "db" | "getSignedInAccount">,
  accessToken: string,
  productId: string,
  hideRecordId: string,
  fixReportedAt: string,
  bodyInput: string,
): Promise<SendHideUnresolvedResult> {
  const account = await deps.getSignedInAccount(accessToken);
  if (account?.accountKind !== "admin") {
    return { status: "not_signed_in" };
  }
  if (!UUID_PATTERN.test(productId)) {
    return { status: "not_found" };
  }
  const body = normalizeProductHideReason(bodyInput);
  if (body === null) {
    return { status: "invalid_body" };
  }
  // 報告の日時は、フォームから受け取る。日時として読めない値は、データベースが誤りを返すため、先に除く
  // (画面が示していた報告と、今の報告が違うときと、同じに扱う)。
  if (Number.isNaN(Date.parse(fixReportedAt))) {
    return { status: "report_changed" };
  }
  const { data, error } = await deps.db.rpc(
    "product_admin_send_hide_unresolved",
    {
      p_session_id: account.sessionId,
      p_auth_user_id: account.authUserId,
      p_product_id: productId,
      p_hide_record_id: UUID_PATTERN.test(hideRecordId)
        ? hideRecordId
        : MISSING_RECORD_ID,
      p_fix_reported_at: fixReportedAt,
      p_body: body,
    },
  );
  if (error) {
    throw error;
  }
  return toSendHideUnresolvedResult(data.status, data.notification_ids);
}

// データベースの関数の結果を、モジュールの結果に直す。
function toSendHideUnresolvedResult(
  status: string | null,
  notificationIds: string[] | null,
): SendHideUnresolvedResult {
  switch (status) {
    case "sent":
      return { status: "sent", notificationIds: notificationIds ?? [] };
    case "rejected":
      return { status: "not_signed_in" };
    case "already_unhidden":
    case "not_reported":
    case "report_changed":
    case "removed":
    case "invalid_body":
    case "not_found":
      return { status };
    default:
      throw new Error(
        `修正が済んでいないことを伝えた結果が分かりません: ${status}`,
      );
  }
}

// 生産者が、自分の商品のうち、管理者が公開停止にしている商品を読む(お知らせのページ。SCR-073。FR-353)。
// 商品ごとに1件で、名前だけを返す(公開停止が複数あっても、1件)。公開停止にした日時の古い順に返す。
// その人のセッションで読み、生産者の id でも絞る(行ごとの決まりで、自分の商品だけが読める)。
export async function listOwnHiddenProducts(
  deps: Pick<ProductHideDeps, "createUserClient">,
  owner: { accessToken: string; producerId: string },
): Promise<{ productId: string; name: string | null }[]> {
  const { data, error } = await deps
    .createUserClient(owner.accessToken)
    .from("products")
    .select("id, name, hidden_at")
    .eq("producer_id", owner.producerId)
    .not("hidden_at", "is", null)
    .order("hidden_at", { ascending: true });
  if (error) {
    throw error;
  }
  return data.map((row) => ({ productId: row.id, name: row.name }));
}

// 管理者の「商品」のページ(SCR-049)の1ページの件数。
export const ADMIN_PRODUCTS_PAGE_SIZE = 20;

// 管理者の「商品」のページに並べる、商品の1件。
export type AdminProductSummary = {
  productId: string;
  producerId: string;
  // 生産者の表示名。ないときは、特定商取引法に基づく表記の氏名(名称)。どちらもないときは null。
  producerName: string | null;
  producerRemoved: boolean;
  name: string;
  photoPath: string | null;
  status: "published" | "archived";
  salesStopped: boolean;
  stock: number;
  // 管理者が公開停止にした日時(解除されていない公開停止のうち、最初の1件の日時)。公開停止にしていないときは null。
  // 1件ごとの日時と理由は、listProductOpenHides で読む。
  hiddenAt: string | null;
  // 公開停止にしたあとに、生産者が商品を変えた日時。変えていないときは null。
  editedAt: string | null;
};

export type AdminProductsPage = {
  products: AdminProductSummary[];
  total: number;
};

export type AdminProductsQuery = {
  // true のときは、管理者が公開停止にしている商品だけを、公開停止にした日時の新しい順に返す。
  onlyHidden: boolean;
  // この生産者の商品だけにする。
  producerId?: string;
  // 商品の名前に、この言葉をすべて含む商品だけにする。
  keyword?: string;
  // 1 から数える。
  page: number;
};

// 管理者が、商品をさがす(SCR-049)。返すのは、公開した商品と、管理者が公開停止にしている商品である。
// その人のセッションでデータベースを呼ぶ(AUTH-040)。ログインを終えた管理者でないときは、空の一覧になる。
export async function listAdminProducts(
  deps: Pick<ProductHideDeps, "createUserClient">,
  accessToken: string,
  query: AdminProductsQuery,
): Promise<AdminProductsPage> {
  if (!Number.isSafeInteger(query.page) || query.page < 1) {
    throw new Error(`ページの番号が正しくありません: ${query.page}`);
  }
  if (query.producerId !== undefined && !UUID_PATTERN.test(query.producerId)) {
    return { products: [], total: 0 };
  }
  const db = deps.createUserClient(accessToken);
  const read = (limit: number, offset: number) =>
    db.rpc("product_admin_list", {
      p_only_hidden: query.onlyHidden,
      // 型では、渡さない引数を表せないため、空の値を渡す(データベースの関数は、空の値を「絞り込まない」と読む)。
      p_producer_id: (query.producerId ?? null) as string,
      p_keyword: (query.keyword ?? null) as string,
      p_limit: limit,
      p_offset: offset,
    });
  const { data, error } = await read(
    ADMIN_PRODUCTS_PAGE_SIZE,
    (query.page - 1) * ADMIN_PRODUCTS_PAGE_SIZE,
  );
  if (error) {
    throw error;
  }
  if (data.length === 0 && query.page > 1) {
    // 読み飛ばす件数が全体に届くと、行がなく、全体の件数も返らない。最初の1件を読み直して、全体の件数を得る。
    const first = await read(1, 0);
    if (first.error) {
      throw first.error;
    }
    return { products: [], total: first.data[0]?.total_count ?? 0 };
  }
  return {
    products: data.map((row) => ({
      productId: row.id,
      producerId: row.producer_id,
      producerName: (row.producer_name as string | null) ?? null,
      producerRemoved: row.producer_removed,
      name: row.name,
      photoPath: (row.photo_path as string | null) ?? null,
      status: row.status === "archived" ? "archived" : "published",
      salesStopped: row.sales_stopped,
      stock: row.stock,
      hiddenAt: (row.hidden_at as string | null) ?? null,
      editedAt: (row.edited_at as string | null) ?? null,
    })),
    total: data[0]?.total_count ?? 0,
  };
}

// 修正の報告があった商品を、報告の古い順に返す(SCR-049。FR-136)。ダッシュボードの件数から開いたときに、件数に入っている
// 商品だけを並べる(countFixReported の products と同じ条件)。1ページ分(ADMIN_PRODUCTS_PAGE_SIZE)と、全体の件数を返す。
// その人のセッションでデータベースを呼ぶ(AUTH-040)。ログインを終えた管理者でないときは、空の一覧になる。
export async function listFixReportedProducts(
  deps: Pick<ProductHideDeps, "createUserClient">,
  accessToken: string,
): Promise<AdminProductsPage> {
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("product_admin_list_fix_reported", {
      p_limit: ADMIN_PRODUCTS_PAGE_SIZE,
      p_offset: 0,
    });
  if (error) {
    throw error;
  }
  return {
    products: data.map((row) => ({
      productId: row.id,
      producerId: row.producer_id,
      producerName: (row.producer_name as string | null) ?? null,
      producerRemoved: row.producer_removed,
      name: row.name,
      photoPath: (row.photo_path as string | null) ?? null,
      status: row.status === "archived" ? "archived" : "published",
      salesStopped: row.sales_stopped,
      stock: row.stock,
      hiddenAt: (row.hidden_at as string | null) ?? null,
      editedAt: (row.edited_at as string | null) ?? null,
    })),
    total: data[0]?.total_count ?? 0,
  };
}

// ダッシュボード(SCR-046)の「対応が必要なもの」に示す、修正の報告があった商品の数(FR-136)。
// 公開停止の件数ではなく、商品で数える(listFixReportedProducts の全体の件数と同じ)。
// その人のセッションでデータベースを呼ぶ(AUTH-040)。ログインを終えた管理者でないときは、0 になる。
export async function countFixReportedProducts(
  deps: Pick<ProductHideDeps, "createUserClient">,
  accessToken: string,
): Promise<number> {
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("product_admin_count_fix_reported");
  if (error) {
    throw error;
  }
  return data;
}

// 修正が済んでいないことを伝える通知(IF-113)の宛先と、伝える中身。中身は、記録から読む。
// 商品の名前と内容は、記録したときの値である(送り直しでも同じ文面にするため。IF-105)。reason は、その公開停止の理由である。
// 宛先は、生産者の会員のメールアドレスである。読めないとき(退会した会員)は null を返し、メールを送らない。
export type ProductHideUnresolvedRecipient = {
  to: string;
  productId: string;
  productName: string;
  reason: string;
  body: string;
};

export async function getProductHideUnresolvedRecipient(
  deps: {
    db: Db;
    // 生産者のメールアドレスは「生産者」が読む(SYS-043)。
    getProducerRecipient: (
      producerId: string,
    ) => Promise<{ to: string } | null>;
  },
  notificationId: string,
): Promise<ProductHideUnresolvedRecipient | null> {
  const { data: record, error } = await deps.db
    .from("product_hide_unresolved_notes")
    .select(
      "body, product_id, product_name, producer_id, product_hide_records (reason)",
    )
    .eq("notification_id", notificationId)
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!record?.product_hide_records) {
    return null;
  }
  const recipient = await deps.getProducerRecipient(record.producer_id);
  if (!recipient) {
    return null;
  }
  return {
    to: recipient.to,
    productId: record.product_id,
    productName: record.product_name,
    reason: record.product_hide_records.reason,
    body: record.body,
  };
}

// 商品の公開停止と、解除した通知(IF-082)の宛先と、伝える中身。中身は、公開停止の記録(ENT-012)から読む。
// 商品の名前、理由、解除したときの商品の状態は、記録したときの値である(送り直しでも同じ文面にするため。IF-105)。
// 宛先は、生産者の会員のメールアドレスである。読めないとき(退会した会員)は null を返し、メールを送らない。
export type ProductHideNoticeRecipient = {
  to: string;
  action: ProductHideAction;
  productId: string;
  productName: string;
  reason: string;
  // 解除したときに、森びとが商品を非公開にしていたか、販売を止めていたか。公開停止にした通知では、どちらも false。
  archived: boolean;
  salesStopped: boolean;
  // この操作のあとの、解除されていない公開停止の件数。公開停止にした通知では、2以上なら、追加である。
  // 解除した通知では、1以上なら、商品は、まだ表示に戻っていない。
  openHidesAfter: number;
};

export async function getProductHideNoticeRecipient(
  deps: {
    db: Db;
    // 生産者のメールアドレスは「生産者」が読む(SYS-043)。
    getProducerRecipient: (
      producerId: string,
    ) => Promise<{ to: string } | null>;
  },
  notificationId: string,
): Promise<ProductHideNoticeRecipient | null> {
  const { data: record, error } = await deps.db
    .from("product_hide_records")
    .select(
      "action, reason, product_id, product_name, producer_id, restored_status, restored_sales_stopped, open_hides_after",
    )
    .eq("notification_id", notificationId)
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!record) {
    return null;
  }
  const recipient = await deps.getProducerRecipient(record.producer_id);
  if (!recipient) {
    return null;
  }
  return {
    to: recipient.to,
    action: toAction(record.action),
    productId: record.product_id,
    productName: record.product_name,
    reason: record.reason,
    archived: record.restored_status === "archived",
    salesStopped: record.restored_sales_stopped ?? false,
    openHidesAfter: record.open_hides_after,
  };
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// どの記録の id でもない値。フォームから受け取った記録の id の形が違うときに、代わりに渡す。
const MISSING_RECORD_ID = "00000000-0000-0000-0000-000000000000";
