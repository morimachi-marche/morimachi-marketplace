import type { SupabaseClient } from "@supabase/supabase-js";

import { normalizeNewlines } from "@/lib/newlines";
import type { Database } from "@/lib/supabase/database.types";
import { characterLength } from "@/lib/text-length";
import type { SignedInAccount } from "@/modules/account";

import {
  ADMIN_PRODUCTS_PAGE_SIZE,
  type AdminProductsPage,
} from "./product-hide";

// お客さんが商品を報告し、生産者が答え、答えのない報告を管理者に上げる(Issue #465)。
// 管理者は、購入者と生産者のお金の流れに入らないため、商品の表示の問題は、まず生産者が受け取って直す。
// 管理者の画面に上げるのは、安全に関わる報告と、答える期限までに生産者が答えなかった報告だけである。
// 会員と生産者の操作は、その人のセッションでデータベースの関数を呼ぶ(AUTH-040)。管理者の「対応済み」は、
// Next.js のアプリが、この画面がログインを終えた管理者かを確かめてから(AUTH-030)、シークレットキーで呼ぶ(AUTH-041)。

type Db = SupabaseClient<Database>;

export type ProductReportDeps = {
  db: Db;
  createUserClient: (accessToken: string) => Db;
  getSignedInAccount: (accessToken: string) => Promise<SignedInAccount | null>;
};

type UserClientDeps = Pick<ProductReportDeps, "createUserClient">;
type Owner = { accessToken: string; producerId: string };

// 報告の内容と、答えの理由の長さの上限。データベースの表の決まり(product_reports_body_check、
// product_reports_answer_reason_check)と同じにする(SYS-017)。
export const PRODUCT_REPORT_TEXT_MAX_LENGTH = 500;

// 報告の種類。並びは、報告の画面に出す順である。
export const PRODUCT_REPORT_KINDS = ["display", "safety", "other"] as const;
export type ProductReportKind = (typeof PRODUCT_REPORT_KINDS)[number];

// 種類の名前。お客さん、生産者、管理者の画面と、通知のメールで、同じ言葉にする。
export const PRODUCT_REPORT_KIND_LABELS: Record<ProductReportKind, string> = {
  display: "表示の誤り",
  safety: "安全に関わること",
  other: "そのほか",
};

export type ProductReportAnswer = "handled" | "no_problem";

export const PRODUCT_REPORT_ANSWER_LABELS: Record<ProductReportAnswer, string> =
  {
    handled: "対応しました",
    no_problem: "問題ありません",
  };

export function readProductReportKind(value: string): ProductReportKind | null {
  return PRODUCT_REPORT_KINDS.find((kind) => kind === value) ?? null;
}

export function readProductReportAnswer(
  value: string,
): ProductReportAnswer | null {
  return value === "handled" || value === "no_problem" ? value : null;
}

// 答える期限の表示(例: 1月2日 23:59)。answerDueOn は、期限の日(日本の日付。YYYY-MM-DD)で、その日の23時59分までに答える。
// withYear を渡すと、年も入れる(古い報告も並ぶ、管理者の画面で使う)。
export function formatAnswerDue(
  answerDueOn: string,
  { withYear = false }: { withYear?: boolean } = {},
): string {
  const [year, month, day] = answerDueOn.split("-").map(Number);
  return `${withYear ? `${year}年` : ""}${month}月${day}日 23:59`;
}

// 答える期限を過ぎたか。today は、今日の日付(日本の日付。YYYY-MM-DD)。日付の形は、文字の順と日付の順が同じである。
function isPastDue(answerDueOn: string, today: string): boolean {
  return answerDueOn < today;
}

// 画面に入れられた文を、保存する形に直す。前後の空白を除き、改行を LF にそろえる(ブラウザは、送るときに CRLF に変える)。
// 空のときと、上限を超えるときは、null を返す。
export function normalizeProductReportText(input: string): string | null {
  const text = normalizeNewlines(input).trim();
  return text.length > 0 &&
    characterLength(text) <= PRODUCT_REPORT_TEXT_MAX_LENGTH
    ? text
    : null;
}

// 報告できない理由。
// not_found: お客さんに表示されていない商品か、記録にない商品。own_product: 自分の商品。
// already_reported: 前に送った報告に、生産者がまだ答えていない。too_many: 24時間のうちに、5件を送っている。
export type ProductReportRefusal =
  "not_found" | "own_product" | "already_reported" | "too_many";

export type CheckProductReportResult =
  "can_report" | ProductReportRefusal | "not_signed_in";

// 会員が、その商品を報告できるかを返す(報告のページを開いたとき)。
export async function checkProductReport(
  deps: UserClientDeps,
  accessToken: string,
  productId: string,
): Promise<CheckProductReportResult> {
  // 商品の id は、URL から受け取る。形の違う値は、データベースが誤りを返すため、先に除く。
  if (!UUID_PATTERN.test(productId)) {
    return "not_found";
  }
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("product_report_check", { p_product_id: productId });
  if (error) {
    throw error;
  }
  switch (data) {
    case "can_report":
    case "not_found":
    case "own_product":
    case "already_reported":
    case "too_many":
      return data;
    case "not_member":
      return "not_signed_in";
    default:
      throw new Error(`商品を報告できるかの結果が分かりません: ${data}`);
  }
}

// 報告した結果。reported: 報告した。notificationIds の通知(生産者へのメール)を、応答のあとに送る。
// invalid: 種類がないか、内容が空か、長すぎる。
export type SendProductReportResult =
  | { status: "reported"; notificationIds: string[] }
  | { status: "invalid" | ProductReportRefusal | "not_signed_in" };

// 会員が、商品を報告する。種類と内容は、画面に入れられた文字のまま受け取り、ここで形を直す。
// 続けての送信(答えのない報告がある商品、24時間に5件)は、データベースの関数が断る。
export async function sendProductReport(
  deps: UserClientDeps,
  accessToken: string,
  productId: string,
  input: { kind: string; body: string },
): Promise<SendProductReportResult> {
  if (!UUID_PATTERN.test(productId)) {
    return { status: "not_found" };
  }
  const kind = readProductReportKind(input.kind);
  const body = normalizeProductReportText(input.body);
  if (kind === null || body === null) {
    return { status: "invalid" };
  }
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("product_report_send", {
      p_product_id: productId,
      p_kind: kind,
      p_body: body,
    });
  if (error) {
    throw error;
  }
  switch (data.status) {
    case "reported":
      return {
        status: "reported",
        notificationIds: data.notification_ids ?? [],
      };
    case "invalid":
    case "not_found":
    case "own_product":
    case "already_reported":
    case "too_many":
      return { status: data.status };
    case "not_member":
      return { status: "not_signed_in" };
    default:
      throw new Error(`商品を報告した結果が分かりません: ${data.status}`);
  }
}

// 生産者の「お知らせ」のページに並べる、まだ答えていない報告の1件。name は、今の商品の名前。
export type OwnUnansweredReport = {
  reportId: string;
  name: string | null;
  kind: ProductReportKind;
  answerDueOn: string;
  overdue: boolean;
};

// 生産者が、自分の商品への報告のうち、まだ答えていないものを読む(お知らせ)。答える期限の早い順に返す。
// その人のセッションで読み、生産者の id でも絞る。だれが報告したかは、列の権限がなく、読めない。
export async function listOwnUnansweredReports(
  deps: UserClientDeps & { todayInJapan: () => string },
  owner: Owner,
): Promise<OwnUnansweredReport[]> {
  const { data, error } = await deps
    .createUserClient(owner.accessToken)
    .from("product_reports")
    .select("id, kind, answer_due_on, products (name)")
    .eq("producer_id", owner.producerId)
    .is("answered_at", null)
    .order("answer_due_on", { ascending: true })
    .order("reported_at", { ascending: true })
    .order("id", { ascending: true });
  if (error) {
    throw error;
  }
  const today = deps.todayInJapan();
  return data.map((row) => ({
    reportId: row.id,
    name: row.products?.name ?? null,
    kind: requireKind(row.kind),
    answerDueOn: row.answer_due_on,
    overdue: isPastDue(row.answer_due_on, today),
  }));
}

// 生産者が答える画面に示す、報告の1件。
export type OwnProductReport = {
  reportId: string;
  productId: string;
  name: string | null;
  kind: ProductReportKind;
  body: string;
  reportedAt: string;
  answerDueOn: string;
  overdue: boolean;
  // 答え。まだ答えていないときは null。
  answer: {
    answer: ProductReportAnswer;
    reason: string | null;
    answeredAt: string;
  } | null;
};

// 生産者が、自分の商品への報告を1件読む。自分の商品への報告でないときと、記録にないときは、null を返す。
export async function getOwnProductReport(
  deps: UserClientDeps & { todayInJapan: () => string },
  owner: Owner,
  reportId: string,
): Promise<OwnProductReport | null> {
  if (!UUID_PATTERN.test(reportId)) {
    return null;
  }
  const { data, error } = await deps
    .createUserClient(owner.accessToken)
    .from("product_reports")
    .select(
      "id, product_id, kind, body, reported_at, answer_due_on, answer, answer_reason, answered_at, products (name)",
    )
    .eq("id", reportId)
    .eq("producer_id", owner.producerId)
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!data) {
    return null;
  }
  const answer = readProductReportAnswer(data.answer ?? "");
  return {
    reportId: data.id,
    productId: data.product_id,
    name: data.products?.name ?? null,
    kind: requireKind(data.kind),
    body: data.body,
    reportedAt: data.reported_at,
    answerDueOn: data.answer_due_on,
    overdue: isPastDue(data.answer_due_on, deps.todayInJapan()),
    answer:
      answer && data.answered_at
        ? {
            answer,
            reason: data.answer_reason,
            answeredAt: data.answered_at,
          }
        : null,
  };
}

// 報告に答えた結果。answered: 答えた。already_answered: すでに答えているため、何も変えなかった。
// invalid_answer: 答えを選んでいない。invalid_reason: 「問題ありません」の理由が空か、長すぎる。
export type AnswerProductReportResult =
  | "answered"
  | "already_answered"
  | "invalid_answer"
  | "invalid_reason"
  | "not_found"
  | "not_producer";

// 生産者が、自分の商品への報告に答える。答えは1回だけで、あとから変えられない。
// 「対応しました」では、理由の欄に入れた文を使わない(選び直す前に入れた文が、残っていることがあるため)。
export async function answerProductReport(
  deps: UserClientDeps,
  accessToken: string,
  reportId: string,
  input: { answer: string; reason: string },
): Promise<AnswerProductReportResult> {
  if (!UUID_PATTERN.test(reportId)) {
    return "not_found";
  }
  const answer = readProductReportAnswer(input.answer);
  if (answer === null) {
    return "invalid_answer";
  }
  const reason =
    answer === "no_problem" ? normalizeProductReportText(input.reason) : null;
  if (answer === "no_problem" && reason === null) {
    return "invalid_reason";
  }
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("product_report_answer", {
      p_report_id: reportId,
      p_answer: answer,
      ...(reason === null ? {} : { p_reason: reason }),
    });
  if (error) {
    throw error;
  }
  switch (data) {
    case "answered":
    case "already_answered":
    case "not_found":
    case "not_producer":
      return data;
    default:
      throw new Error(`報告に答えた結果が分かりません: ${data}`);
  }
}

// 報告を対応済みにした結果。closed: 対応済みにした。already_closed: すでに対応済みのため、何も変えなかった。
// not_needed: 対応が要る報告でないため、何も変えなかった。not_found: この商品への報告にない。
export type CloseProductReportResult = {
  status:
    "closed" | "already_closed" | "not_needed" | "not_found" | "not_signed_in";
};

// 管理者が、報告を対応済みにする。reportId の1件だけを、対応済みにする。オーナーとスタッフの両方が使える。
export async function closeProductReport(
  deps: Pick<ProductReportDeps, "db" | "getSignedInAccount">,
  accessToken: string,
  productId: string,
  reportId: string,
): Promise<CloseProductReportResult> {
  const account = await deps.getSignedInAccount(accessToken);
  if (account?.accountKind !== "admin") {
    return { status: "not_signed_in" };
  }
  if (!UUID_PATTERN.test(productId) || !UUID_PATTERN.test(reportId)) {
    return { status: "not_found" };
  }
  const { data, error } = await deps.db.rpc("product_admin_close_report", {
    p_session_id: account.sessionId,
    p_auth_user_id: account.authUserId,
    p_product_id: productId,
    p_report_id: reportId,
  });
  if (error) {
    throw error;
  }
  switch (data) {
    case "closed":
    case "already_closed":
    case "not_needed":
    case "not_found":
      return { status: data };
    case "rejected":
      return { status: "not_signed_in" };
    default:
      throw new Error(`報告を対応済みにした結果が分かりません: ${data}`);
  }
}

// 対応が要る報告がある商品(「対応が要る商品」。SCR-049)。安全に関わる報告がある商品を先に、報告の古い順に並べる。
// その人のセッションでデータベースを呼ぶ(AUTH-040)。ログインを終えた管理者でないときは、空の一覧になる。
export async function listReportedProducts(
  deps: UserClientDeps,
  accessToken: string,
): Promise<AdminProductsPage> {
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("product_admin_list_reported", {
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

// ダッシュボード(SCR-046)の「対応が必要なもの」に示す、対応が要る商品の数(FR-136)。報告の件数ではなく、商品で数える。
export async function countReportedProducts(
  deps: UserClientDeps,
  accessToken: string,
): Promise<number> {
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("product_admin_count_reported");
  if (error) {
    throw error;
  }
  return data;
}

// 管理者の画面に示す、報告の1件。
export type AdminProductReport = {
  reportId: string;
  productId: string;
  kind: ProductReportKind;
  body: string;
  reportedAt: string;
  // 報告した会員のメールアドレス。退会して、アカウントが消えているときは null。
  reporterEmail: string | null;
  answerDueOn: string;
  // 答える期限までに、生産者が答えなかったか(期限のあとに答えた報告を含む)。
  overdue: boolean;
  answer: OwnProductReport["answer"];
  // 対応が要る報告か(「対応済み」のボタンを出すか)。
  needsAdmin: boolean;
  // 対応済みにした日時と、管理者。まだのときは null。管理者のアカウントが消えているときは、closedByEmail が null。
  closed: { closedAt: string; closedByEmail: string | null } | null;
};

// 商品への報告と、生産者の答えを、報告の新しい順に返す(SCR-049)。管理者だけが読める。
// onlyNeeded が true のときは、対応が要る報告だけを返す。
export async function listProductReports(
  deps: UserClientDeps,
  accessToken: string,
  productIds: string[],
  { onlyNeeded }: { onlyNeeded: boolean },
): Promise<AdminProductReport[]> {
  const ids = productIds.filter((id) => UUID_PATTERN.test(id));
  if (ids.length === 0) {
    return [];
  }
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("product_admin_list_reports", {
      p_product_ids: ids,
      p_only_needed: onlyNeeded,
    });
  if (error) {
    throw error;
  }
  return data.map((row) => {
    // データベースの関数が返す表の列は、型では空でないものとして作られる。空のことがある列を、null として扱う。
    const answer = readProductReportAnswer((row.answer as string | null) ?? "");
    const closedAt = (row.closed_at as string | null) ?? null;
    return {
      reportId: row.id,
      productId: row.product_id,
      kind: requireKind(row.kind),
      body: row.body,
      reportedAt: row.reported_at,
      reporterEmail: (row.reporter_email as string | null) ?? null,
      answerDueOn: row.answer_due_on,
      overdue: row.overdue,
      answer: answer
        ? {
            answer,
            reason: (row.answer_reason as string | null) ?? null,
            answeredAt: row.answered_at,
          }
        : null,
      needsAdmin: row.needs_admin,
      closed: closedAt
        ? {
            closedAt,
            closedByEmail: (row.closed_by_email as string | null) ?? null,
          }
        : null,
    };
  });
}

// 商品の報告が届いたことを伝える通知の宛先と、伝える中身。中身は、記録から読む。
// 商品の名前と内容は、記録したときの値である(送り直しでも同じ文面にするため。IF-105)。だれが報告したかは、読まない。
// 宛先は、生産者の会員のメールアドレスである。読めないとき(退会した会員)は null を返し、メールを送らない。
export type ProductReportRecipient = {
  to: string;
  reportId: string;
  productName: string;
  kindLabel: string;
  body: string;
  // 答える期限の表示(例: 1月2日 23:59)。
  answerDue: string;
};

export async function getProductReportRecipient(
  deps: {
    db: Db;
    // 生産者のメールアドレスは「生産者」が読む(SYS-043)。
    getProducerRecipient: (
      producerId: string,
    ) => Promise<{ to: string } | null>;
  },
  notificationId: string,
): Promise<ProductReportRecipient | null> {
  const { data: record, error } = await deps.db
    .from("product_reports")
    .select("id, producer_id, product_name, kind, body, answer_due_on")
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
    reportId: record.id,
    productName: record.product_name,
    kindLabel: PRODUCT_REPORT_KIND_LABELS[requireKind(record.kind)],
    body: record.body,
    answerDue: formatAnswerDue(record.answer_due_on),
  };
}

function requireKind(value: string): ProductReportKind {
  const kind = readProductReportKind(value);
  if (!kind) {
    throw new Error(`商品の報告の種類が分かりません: ${value}`);
  }
  return kind;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
