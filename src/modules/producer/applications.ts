import type { SupabaseClient } from "@supabase/supabase-js";

import { EMAIL_MAX_LENGTH, isValidEmail, normalizeEmail } from "@/lib/email";
import { normalizeNewlines } from "@/lib/newlines";
import type { Database } from "@/lib/supabase/database.types";
import { characterLength } from "@/lib/text-length";
import type { IssuedLink, SignedInAccount } from "@/modules/account";

// 出店の申し込み(Issue #434)。出店の案内のページ(SCR-076)から、ログインせずに申し込み、
// 管理者が、管理者の画面(SCR-077)で、招待を送る(FR-001)か、招待しないかを選ぶ。
// 申し込みでは、アカウントも生産者の役割も作らず、メールも送らない。
// 続けての送信(同じメールアドレスは1件、サイト全体で24時間に50件)は、データベースの関数が止める。

type Db = SupabaseClient<Database>;

// 欄の長さの上限。データベースの check と同じにする(SYS-017)。文字の数え方も、データベースと同じである(characterLength)。
export const SHOP_APPLICATION_MAX_LENGTHS = {
  applicantName: 50,
  shopName: 50,
  email: EMAIL_MAX_LENGTH,
  items: 500,
} as const;

export type ShopApplicationField = keyof typeof SHOP_APPLICATION_MAX_LENGTHS;

export type ShopApplicationInput = Record<ShopApplicationField, string>;

// 申し込んだ結果。
// accepted: 受け付けた。まだ対応していない申し込みが、同じメールアドレスにあるときも、同じ値を返す
//   (申し込みがあるかを、送った人に教えないため)。
// closed: 24時間に受け付ける件数に達している。
// invalid: 空の欄か、長すぎる欄か、形の正しくないメールアドレスがある。
export type SubmitShopApplicationResult = {
  status: "accepted" | "closed" | "invalid";
};

// 出店を申し込む。入口は、人のブラウザからの送信かを確かめてから呼ぶ(AUTH-042)。
export async function submitShopApplication(
  deps: { db: Db },
  input: ShopApplicationInput,
): Promise<SubmitShopApplicationResult> {
  const value: ShopApplicationInput = {
    // 1行の欄。送られた値に改行があれば、空白に直す。
    applicantName: input.applicantName.replace(/[\r\n]+/g, " ").trim(),
    shopName: input.shopName.replace(/[\r\n]+/g, " ").trim(),
    email: normalizeEmail(input.email),
    // 改行を残す。改行は LF にそろえ、画面の文字数と同じく、1文字と数える。
    items: normalizeNewlines(input.items).trim(),
  };
  const fields = Object.keys(
    SHOP_APPLICATION_MAX_LENGTHS,
  ) as ShopApplicationField[];
  if (
    fields.some(
      (field) =>
        value[field] === "" ||
        characterLength(value[field]) > SHOP_APPLICATION_MAX_LENGTHS[field],
    ) ||
    !isValidEmail(value.email)
  ) {
    return { status: "invalid" };
  }

  const { data, error } = await deps.db.rpc("producer_submit_application", {
    p_applicant_name: value.applicantName,
    p_shop_name: value.shopName,
    p_email: value.email,
    p_items: value.items,
  });
  if (error) {
    throw error;
  }
  switch (data) {
    case "accepted":
    case "closed":
    case "invalid":
      return { status: data };
    default:
      throw new Error(`出店を申し込んだ結果が分かりません: ${data}`);
  }
}

export type OpenShopApplication = {
  applicationId: string;
  applicantName: string;
  shopName: string;
  email: string;
  items: string;
  appliedAt: string;
};

export type HandledShopApplication = OpenShopApplication & {
  result: "invited" | "declined";
  handledAt: string;
};

type ReadDeps = { createUserClient: (accessToken: string) => Db };

// まだ対応していない申し込みを、届いた日時の古い順に返す。
// ログインを終えた管理者でないときは、空を返す(データベースの関数が、この画面のログインの状態で確かめる)。
export async function listOpenShopApplications(
  deps: ReadDeps,
  accessToken: string,
): Promise<OpenShopApplication[]> {
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("producer_list_open_applications");
  if (error) {
    throw error;
  }
  return data.map(toApplication);
}

// 対応した申し込みを、対応した日時の新しい順に返す。読める人は、上の関数と同じである。
export async function listHandledShopApplications(
  deps: ReadDeps,
  accessToken: string,
): Promise<HandledShopApplication[]> {
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("producer_list_handled_applications");
  if (error) {
    throw error;
  }
  return data.map((row) => {
    if (row.result !== "invited" && row.result !== "declined") {
      throw new Error(`申し込みに対応した結果が分かりません: ${row.result}`);
    }
    return {
      ...toApplication(row),
      result: row.result,
      handledAt: row.handled_at,
    };
  });
}

type ApplicationRow =
  Database["public"]["Functions"]["producer_list_open_applications"]["Returns"][number];

function toApplication(row: ApplicationRow): OpenShopApplication {
  return {
    applicationId: row.application_id,
    applicantName: row.applicant_name,
    shopName: row.shop_name,
    email: row.email,
    items: row.items,
    appliedAt: row.applied_at,
  };
}

// まだ対応していない申し込みの数(SCR-046。FR-136)。ログインを終えた管理者でないときは、0 になる。
export async function countOpenShopApplications(
  deps: ReadDeps,
  accessToken: string,
): Promise<number> {
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("producer_count_open_applications");
  if (error) {
    throw error;
  }
  return data;
}

type HandleDeps = {
  db: Db;
  getSignedInAccount: (accessToken: string) => Promise<SignedInAccount | null>;
};

export type InviteApplicantDeps = HandleDeps & {
  issueExpiringLink: () => IssuedLink;
  newId: () => string;
};

// 招待を送った結果。
// sent: 招待の通知を記録し、申し込みを対応済みにした。notificationId で、すぐに送る。
// admin_email、already_producer: 「森びと管理」の招待のフォームと同じ理由で、送らなかった(FR-004、ENT-005)。申し込みは変えていない。
// already_handled: ほかの画面で、すでに対応した。not_found: 記録にない(残す期間を過ぎた申し込みを含む)。
// not_signed_in: この画面は、ログインを終えた管理者のログインの状態ではない。
export type InviteApplicantResult =
  | { status: "sent"; notificationId: string }
  | {
      status:
        | "admin_email"
        | "already_producer"
        | "already_handled"
        | "not_found"
        | "not_signed_in";
    };

// 申し込んだ人に、生産者の招待を送る(FR-001)。招待の作成と、申し込みを対応済みにする書き込みは、
// データベースの関数が、1つのトランザクションで行う。
export async function inviteShopApplicant(
  deps: InviteApplicantDeps,
  accessToken: string,
  applicationId: string,
): Promise<InviteApplicantResult> {
  const account = await deps.getSignedInAccount(accessToken);
  if (account?.accountKind !== "admin") {
    return { status: "not_signed_in" };
  }
  // 申し込みの id は、画面の送信から受け取る。形の違う値は、データベースが誤りを返すため、先に除く。
  if (!UUID_PATTERN.test(applicationId)) {
    return { status: "not_found" };
  }

  const link = deps.issueExpiringLink();
  const notificationId = deps.newId();
  const { data, error } = await deps.db.rpc("producer_invite_applicant", {
    p_session_id: account.sessionId,
    p_auth_user_id: account.authUserId,
    p_application_id: applicationId,
    p_link_id: link.linkId,
    p_token_hash: link.tokenHash,
    p_expires_at: link.expiresAt,
    p_notification_id: notificationId,
  });
  if (error) {
    throw error;
  }
  switch (data) {
    case "sent":
      return { status: "sent", notificationId };
    case "admin_email":
    case "already_producer":
    case "already_handled":
    case "not_found":
      return { status: data };
    case "rejected":
      return { status: "not_signed_in" };
    default:
      throw new Error(`申し込んだ人を招待した結果が分かりません: ${data}`);
  }
}

// 招待しないことを記録した結果。値の意味は、上の InviteApplicantResult と同じである。
export type DeclineApplicationResult = {
  status: "declined" | "already_handled" | "not_found" | "not_signed_in";
};

// 申し込んだ人を招待しないことを記録する。申し込んだ人には、何も送らない。
export async function declineShopApplication(
  deps: HandleDeps,
  accessToken: string,
  applicationId: string,
): Promise<DeclineApplicationResult> {
  const account = await deps.getSignedInAccount(accessToken);
  if (account?.accountKind !== "admin") {
    return { status: "not_signed_in" };
  }
  if (!UUID_PATTERN.test(applicationId)) {
    return { status: "not_found" };
  }

  const { data, error } = await deps.db.rpc("producer_decline_application", {
    p_session_id: account.sessionId,
    p_auth_user_id: account.authUserId,
    p_application_id: applicationId,
  });
  if (error) {
    throw error;
  }
  switch (data) {
    case "declined":
    case "already_handled":
    case "not_found":
      return { status: data };
    case "rejected":
      return { status: "not_signed_in" };
    default:
      throw new Error(`招待しないことを記録した結果が分かりません: ${data}`);
  }
}

// 1回の呼び出しで削除する件数の上限(OPS-031)。残りは、次の回に回す。
export const SHOP_APPLICATION_CLEANUP_LIMIT = 100;

// 残す期間を過ぎた申し込みを、行ごと削除する。1日1回の処理が呼ぶ。削除した数を返す。
// 何度呼ばれても、遅れて呼ばれても、同じ結果になる(SYS-024)。削除する時期は、データベースの関数が、申し込みの日時から求める(NFR-023)。
export async function deleteExpiredShopApplications(
  deps: { db: Db },
  limit: number = SHOP_APPLICATION_CLEANUP_LIMIT,
): Promise<number> {
  const { data, error } = await deps.db.rpc(
    "producer_delete_expired_applications",
    { p_limit: limit },
  );
  if (error) {
    throw error;
  }
  return data;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
