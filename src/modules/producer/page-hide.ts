import type { SupabaseClient } from "@supabase/supabase-js";

import { normalizeNewlines } from "@/lib/newlines";
import type { Database } from "@/lib/supabase/database.types";
import { characterLength } from "@/lib/text-length";
import type { SignedInAccount } from "@/modules/account";

// 記録の「足りない項目」(producer_page_hide_records.missing_fields)の値を、公開の項目に直す関数は、公開する関数の結果でも使うため、
// ページの情報のファイルに置く。
export { toMissingPublishFields } from "./page";

// 管理者が、生産者のページを公開停止にし、公開停止を解除する(SCR-048。FR-300〜FR-307。基本設計書の TRN-065、TRN-066、SYS-048)。
// 作りの決定は、Issue #420 にある。
// Next.js のアプリが、この画面がログインを終えた管理者かを確かめてから(AUTH-030)、シークレットキーでデータベースの関数を呼ぶ(AUTH-041)。
// データベースの関数も、この画面のセッションが、外されていない管理者かを、もう一度確かめる(SYS-018)。
// 片方の確かめに誤りがあっても、管理者でない人に、公開停止にさせず、解除させないためである(NFR-011)。
// 状態の変更、公開停止の記録(ENT-037)、通知(IF-111)は、関数1つの書き込みで変える(SYS-022)。

type Db = SupabaseClient<Database>;

export type PageHideDeps = {
  db: Db;
  createUserClient: (accessToken: string) => Db;
  getSignedInAccount: (accessToken: string) => Promise<SignedInAccount | null>;
  // 公開停止にしたページの画像を、前の URL で読めなくする(page-photos.ts の replaceHiddenPagePhotos)。
  replaceHiddenPhotos: (producerId: string) => Promise<unknown>;
};

// 理由の長さの上限。データベースの表の決まり(producer_page_hide_records_reason_check)と同じにする(SYS-017)。
// 理由は、通知のメールにそのまま入る。
export const PAGE_HIDE_REASON_MAX_LENGTH = 500;

// 画面に入れられた理由を、保存する形に直す。前後の空白を除き、改行を LF にそろえる(ブラウザは、送るときに CRLF に変える)。
// 空のときと、上限を超えるときは、null を返す。
export function normalizePageHideReason(input: string): string | null {
  const reason = normalizeNewlines(input).trim();
  return reason.length > 0 &&
    characterLength(reason) <= PAGE_HIDE_REASON_MAX_LENGTH
    ? reason
    : null;
}

// 公開停止にした結果、解除した結果。公開停止は、問題1件ごとの記録で、1つのページが、同時に複数持てる(Issue #492)。
// hidden: 公開停止にした。hide_added: 公開停止のページに、別の理由の公開停止を追加した。
// unhidden: 1件を解除し、解除されていない公開停止がなくなった(ページは、公開停止にする前の状態に戻る)。
// unhidden_one: 1件を解除したが、ほかの公開停止が残っている(ページは、準備中の表示のままである)。
// この4つでは、notificationIds の通知(IF-111)を、応答のあとに送る。役割が外れた生産者のページの公開停止を解除したときは、空である(FR-306)。
// duplicate_reason: 同じ理由の、解除されていない公開停止があるため、何も変えなかった(続けて2回送られたとき)。
// not_hidden: 公開停止でないため、何も変えなかった。
// already_unhidden: その公開停止は、すでに解除されているため、何も変えなかった。
// invalid_reason: 理由が空か、長すぎる。
// not_found: 記録にない生産者。removed: 役割が外れた生産者のページは開けないため、公開停止にしなかった。
// not_signed_in: この画面は、ログインを終えた管理者のセッションではない。
export type HidePageResult =
  | { status: "hidden" | "hide_added"; notificationIds: string[] }
  | {
      status:
        | "duplicate_reason"
        | "invalid_reason"
        | "not_found"
        | "removed"
        | "not_signed_in";
    };

export type UnhidePageResult =
  | { status: "unhidden" | "unhidden_one"; notificationIds: string[] }
  | {
      status:
        | "not_hidden"
        | "already_unhidden"
        | "invalid_reason"
        | "not_found"
        | "not_signed_in";
    };

// 解除するときは、解除する「公開停止にした」記録(ENT-037)の id を渡す。
type Operation =
  | { name: "producer_admin_hide_page" }
  | { name: "producer_admin_unhide_page"; hideRecordId: string };

// 2つの操作に共通の、確かめと呼び出し。理由は、画面に入れられた文字のまま受け取り、ここで形を直す。
async function callOperation(
  deps: Pick<PageHideDeps, "db" | "getSignedInAccount">,
  operation: Operation,
  accessToken: string,
  producerId: string,
  reasonInput: string,
): Promise<
  | { status: "not_signed_in" | "invalid_reason" | "not_found" }
  | { status: "called"; result: string | null; notificationIds: string[] }
> {
  const account = await deps.getSignedInAccount(accessToken);
  if (account?.accountKind !== "admin") {
    return { status: "not_signed_in" };
  }
  // 生産者の id は、フォームから受け取る。形の違う値は、データベースが誤りを返すため、先に除く。
  if (!UUID_PATTERN.test(producerId)) {
    return { status: "not_found" };
  }
  const reason = normalizePageHideReason(reasonInput);
  if (reason === null) {
    return { status: "invalid_reason" };
  }

  const args = {
    p_session_id: account.sessionId,
    p_auth_user_id: account.authUserId,
    p_producer_id: producerId,
    p_reason: reason,
  };
  const { data, error } =
    operation.name === "producer_admin_unhide_page"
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

// 生産者のページを公開停止にする。公開停止のページには、別の理由の公開停止を追加する(FR-300〜FR-302、FR-307)。
// オーナーとスタッフの両方が使える。
// 公開停止にしたあと、続けて、画像を前の URL で読めなくする(FR-301)。追加のときは、公開されていたことがある画像は、
// すでに置き換えてあるため、行わない。この処理が失敗しても、公開停止にした結果は変えない。
// ページは、すでに準備中の表示になっており、残った画像は、5分ごとの処理が置き換える(OPS-051)。
export async function hidePage(
  deps: Pick<PageHideDeps, "db" | "getSignedInAccount" | "replaceHiddenPhotos">,
  accessToken: string,
  producerId: string,
  reasonInput: string,
): Promise<HidePageResult> {
  const called = await callOperation(
    deps,
    { name: "producer_admin_hide_page" },
    accessToken,
    producerId,
    reasonInput,
  );
  if (called.status !== "called") {
    return called;
  }
  switch (called.result) {
    case "hidden":
      try {
        await deps.replaceHiddenPhotos(producerId);
      } catch (error) {
        console.error(
          `公開停止にしたページの画像を置き換えられなかった(生産者 ${producerId})`,
          error,
        );
      }
      return { status: "hidden", notificationIds: called.notificationIds };
    case "hide_added":
      return { status: "hide_added", notificationIds: called.notificationIds };
    case "duplicate_reason":
    case "invalid_reason":
    case "not_found":
    case "removed":
      return { status: called.result };
    default:
      throw new Error(
        `生産者のページを公開停止にした結果が分かりません: ${called.result}`,
      );
  }
}

// 生産者のページの公開停止を1件、解除する(FR-304〜FR-307)。オーナーとスタッフの両方が使える。
// hideRecordId は、解除のページが示していた「公開停止にした」記録の id である(listPageOpenHides で読んだ値を、フォームで受け取る)。
// 解除するのは、その1件だけで、ほかの公開停止は残る。管理者が確認した問題と、解除される問題を、同じにするためである(FR-304)。
// その公開停止が、すでに解除されているときは、何も変えない(already_unhidden)。
export async function unhidePage(
  deps: Pick<PageHideDeps, "db" | "getSignedInAccount">,
  accessToken: string,
  producerId: string,
  hideRecordId: string,
  reasonInput: string,
): Promise<UnhidePageResult> {
  // 記録の id は、フォームから受け取る。形の違う値は、データベースが誤りを返すため、ない記録の id に置き換える
  // (データベースの関数が、ログインの状態、理由、生産者を確かめたあとに、already_unhidden を返す)。
  const called = await callOperation(
    deps,
    {
      name: "producer_admin_unhide_page",
      hideRecordId: UUID_PATTERN.test(hideRecordId)
        ? hideRecordId
        : MISSING_RECORD_ID,
    },
    accessToken,
    producerId,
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
        `生産者のページの公開停止を解除した結果が分かりません: ${called.result}`,
      );
  }
}

// 解除されていない公開停止の1件(まだ解除されていない「公開停止にした」記録。ENT-037)。recordId は、解除するときに渡す。
export type PageHide = {
  recordId: string;
  reason: string;
  hiddenAt: string;
};

// 管理者が、生産者のページの、解除されていない公開停止を、公開停止にした順に読む(SCR-048 の、生産者の詳細と、解除のページ)。
// 公開停止でないページでは、空の一覧を返す。
// その人のセッションでデータベースを呼ぶ(AUTH-040)。ログインを終えた管理者でないときも、空になる。
export async function listPageOpenHides(
  deps: Pick<PageHideDeps, "createUserClient">,
  accessToken: string,
  producerId: string,
): Promise<PageHide[]> {
  if (!UUID_PATTERN.test(producerId)) {
    return [];
  }
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("producer_admin_list_open_page_hides", { p_producer_id: producerId });
  if (error) {
    throw error;
  }
  return data.map((row) => ({
    recordId: row.id,
    reason: row.reason,
    hiddenAt: row.changed_at,
  }));
}

export type PageHideAction = "hidden" | "unhidden";

function toAction(value: string): PageHideAction {
  if (value !== "hidden" && value !== "unhidden") {
    throw new Error(`公開停止の記録の操作が分かりません: ${value}`);
  }
  return value;
}

// 公開停止の記録(ENT-037)の1件。changedByEmail は、操作した管理者のアカウントが消えているときは null である。
// hiddenRecordId は、解除の記録が指す、解除した「公開停止にした」記録の id である(「公開停止にした」記録では null)。
export type PageHideRecord = {
  recordId: string;
  hiddenRecordId: string | null;
  changedAt: string;
  action: PageHideAction;
  reason: string;
  changedByEmail: string | null;
};

// 生産者のページの公開停止の記録を、新しい順に返す(SCR-048、SCR-007。FR-307)。
// その人のセッションでデータベースを呼ぶ(AUTH-040)。ログインを終えた管理者でないときは、空の一覧になる。
export async function listPageHideRecords(
  deps: Pick<PageHideDeps, "createUserClient">,
  accessToken: string,
  producerId: string,
): Promise<PageHideRecord[]> {
  if (!UUID_PATTERN.test(producerId)) {
    return [];
  }
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("producer_list_page_hide_records", { p_producer_id: producerId });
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

// 生産者に示す、解除されていない公開停止の1件(SCR-039)。
export type OwnPageHide = { reason: string; hiddenAt: string };

// 生産者が、自分のページの、解除されていない公開停止を、公開停止にした順に読む(SCR-039。FR-302)。
// その人のセッションで読み、生産者の id でも絞る。記録がないときは、空の一覧を返す。
// ページが公開停止かどうかは、ページの情報(ProducerPage の hiddenAt)で確かめてから呼ぶ。
export async function listOwnPageOpenHides(
  deps: Pick<PageHideDeps, "createUserClient">,
  owner: { accessToken: string; producerId: string },
): Promise<OwnPageHide[]> {
  const { data, error } = await deps
    .createUserClient(owner.accessToken)
    .from("producer_page_hide_records")
    .select("id, action, reason, changed_at, hidden_record_id")
    .eq("producer_id", owner.producerId)
    .order("changed_at", { ascending: true });
  if (error) {
    throw error;
  }
  // 解除の記録から指されていない「公開停止にした」記録が、解除されていない公開停止である。
  const unhidden = new Set(data.map((row) => row.hidden_record_id));
  return data
    .filter((row) => row.action === "hidden" && !unhidden.has(row.id))
    .map((row) => ({ reason: row.reason, hiddenAt: row.changed_at }));
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// どの記録の id でもない値。フォームから受け取った記録の id の形が違うときに、代わりに渡す。
const MISSING_RECORD_ID = "00000000-0000-0000-0000-000000000000";
