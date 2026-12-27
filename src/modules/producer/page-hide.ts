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

// 公開停止にした結果、解除した結果。
// hidden、unhidden: 変えた。notificationIds の通知(IF-111)を、応答のあとに送る。役割が外れた生産者のページの公開停止を解除したときは、空である(FR-306)。
// already_hidden: すでに公開停止のため、何も変えなかった。not_hidden: 公開停止でないため、何も変えなかった。
// invalid_reason: 理由が空か、長すぎる。
// not_found: 記録にない生産者。removed: 役割が外れた生産者のページは開けないため、公開停止にしなかった。
// not_signed_in: この画面は、ログインを終えた管理者のセッションではない。
export type HidePageResult =
  | { status: "hidden"; notificationIds: string[] }
  | {
      status:
        | "already_hidden"
        | "invalid_reason"
        | "not_found"
        | "removed"
        | "not_signed_in";
    };

export type UnhidePageResult =
  | { status: "unhidden"; notificationIds: string[] }
  | {
      status: "not_hidden" | "invalid_reason" | "not_found" | "not_signed_in";
    };

type Operation = "producer_admin_hide_page" | "producer_admin_unhide_page";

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

  const { data, error } = await deps.db.rpc(operation, {
    p_session_id: account.sessionId,
    p_auth_user_id: account.authUserId,
    p_producer_id: producerId,
    p_reason: reason,
  });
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

// 生産者のページを公開停止にする(FR-300〜FR-302、FR-307)。オーナーとスタッフの両方が使える。
// 公開停止にしたあと、続けて、画像を前の URL で読めなくする(FR-301)。この処理が失敗しても、公開停止にした結果は変えない。
// ページは、すでに準備中の表示になっており、残った画像は、5分ごとの処理が置き換える(OPS-051)。
export async function hidePage(
  deps: Pick<PageHideDeps, "db" | "getSignedInAccount" | "replaceHiddenPhotos">,
  accessToken: string,
  producerId: string,
  reasonInput: string,
): Promise<HidePageResult> {
  const called = await callOperation(
    deps,
    "producer_admin_hide_page",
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
    case "already_hidden":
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

// 生産者のページの公開停止を解除する(FR-304〜FR-307)。オーナーとスタッフの両方が使える。
export async function unhidePage(
  deps: Pick<PageHideDeps, "db" | "getSignedInAccount">,
  accessToken: string,
  producerId: string,
  reasonInput: string,
): Promise<UnhidePageResult> {
  const called = await callOperation(
    deps,
    "producer_admin_unhide_page",
    accessToken,
    producerId,
    reasonInput,
  );
  if (called.status !== "called") {
    return called;
  }
  switch (called.result) {
    case "unhidden":
      return { status: "unhidden", notificationIds: called.notificationIds };
    case "not_hidden":
    case "invalid_reason":
    case "not_found":
      return { status: called.result };
    default:
      throw new Error(
        `生産者のページの公開停止を解除した結果が分かりません: ${called.result}`,
      );
  }
}

export type PageHideAction = "hidden" | "unhidden";

function toAction(value: string): PageHideAction {
  if (value !== "hidden" && value !== "unhidden") {
    throw new Error(`公開停止の記録の操作が分かりません: ${value}`);
  }
  return value;
}

// 公開停止の記録(ENT-037)の1件。changedByEmail は、操作した管理者のアカウントが消えているときは null である。
export type PageHideRecord = {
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
    changedAt: row.changed_at,
    action: toAction(row.action),
    reason: row.reason,
    // データベースの関数が返す表の列は、型では空でないものとして作られる。空のことがある列を、null として扱う。
    changedByEmail: (row.changed_by_email as string | null) ?? null,
  }));
}

// 生産者が、自分のページが公開停止のときに、その理由を読む(SCR-039)。その人のセッションで読み、生産者の id でも絞る。
// いちばん新しい「公開停止にした」記録の理由を返す。記録がないときは、null を返す。
// ページが公開停止かどうかは、ページの情報(ProducerPage の hiddenAt)で確かめてから呼ぶ。
export async function getOwnPageHideReason(
  deps: Pick<PageHideDeps, "createUserClient">,
  owner: { accessToken: string; producerId: string },
): Promise<string | null> {
  const { data, error } = await deps
    .createUserClient(owner.accessToken)
    .from("producer_page_hide_records")
    .select("reason")
    .eq("producer_id", owner.producerId)
    .eq("action", "hidden")
    .order("changed_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    throw error;
  }
  return data?.reason ?? null;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
