import type { SupabaseClient } from "@supabase/supabase-js";

import { normalizeNewlines } from "@/lib/newlines";
import type { Database } from "@/lib/supabase/database.types";
import { characterLength } from "@/lib/text-length";
import type { SignedInAccount } from "@/modules/account";

// 管理者が、新しく公開した商品を確認し、気づいた点を生産者に伝える(SCR-049。FR-349〜FR-352。Issue #466)。
// 公開は止めない。生産者が公開した商品は、すぐ購入者に表示され、管理者は、あとから確認する。
// テキストの誤りや説明の不足は、公開停止(product-hide.ts)の理由にならないため、公開したまま、気づいた点を伝える。
// 修正するかどうかは、生産者が決める。管理者と生産者の間で、やり取りはしない。
// 書き込みは、Next.js のアプリが、この画面がログインを終えた管理者かを確かめてから(AUTH-030)、シークレットキーで
// データベースの関数を呼ぶ(AUTH-041)。データベースの関数も、もう一度確かめる(SYS-018)。

type Db = SupabaseClient<Database>;

export type ProductCheckDeps = {
  db: Db;
  createUserClient: (accessToken: string) => Db;
  getSignedInAccount: (accessToken: string) => Promise<SignedInAccount | null>;
};

// 気づいた点の内容の長さの上限。データベースの表の決まり(product_admin_notes_body_check)と同じにする(SYS-017)。
// 内容は、通知のメールにそのまま入る。
export const PRODUCT_ADMIN_NOTE_MAX_LENGTH = 500;

// 画面に入れられた内容を、保存する形に直す。前後の空白を除き、改行を LF にそろえる(ブラウザは、送るときに CRLF に変える)。
// 空のときと、上限を超えるときは、null を返す。
export function normalizeProductAdminNote(input: string): string | null {
  const body = normalizeNewlines(input).trim();
  return body.length > 0 &&
    characterLength(body) <= PRODUCT_ADMIN_NOTE_MAX_LENGTH
    ? body
    : null;
}

// 確認済みにした結果。
// checked: 確認済みにした。already_checked: すでに確認済みのため、何も変えなかった。
// not_found: 記録にない商品か、下書き。not_signed_in: この画面は、ログインを終えた管理者のセッションではない。
export type CheckProductResult = {
  status: "checked" | "already_checked" | "not_found" | "not_signed_in";
};

// 気づいた点を伝えた結果。
// sent: 伝えた。notificationIds の通知を、応答のあとに送る。
// already_open: 終えていない気づいた点があるため、伝えなかった。invalid_body: 内容が空か、長すぎる。
// not_published: 生産者が非公開にした商品。hidden: 管理者が公開停止にしている商品。removed: 役割が外れた生産者の商品。
// どれも、購入者に表示されていないため、伝えなかった。
export type SendProductNoteResult =
  | { status: "sent"; notificationIds: string[] }
  | {
      status:
        | "already_open"
        | "invalid_body"
        | "not_found"
        | "not_published"
        | "hidden"
        | "removed"
        | "not_signed_in";
    };

// 気づいた点を終えた結果。closed: 終えた。
// not_open: 渡した気づいた点は、この商品の、終えていない気づいた点でないため、何も変えなかった(すでに終えている)。
export type CloseProductNoteResult = {
  status: "closed" | "not_open" | "not_found" | "not_signed_in";
};

async function signedInAdmin(
  deps: Pick<ProductCheckDeps, "getSignedInAccount">,
  accessToken: string,
): Promise<SignedInAccount | null> {
  const account = await deps.getSignedInAccount(accessToken);
  return account?.accountKind === "admin" ? account : null;
}

// 管理者が、商品を確認済みにする。オーナーとスタッフの両方が使える。
export async function checkProduct(
  deps: Pick<ProductCheckDeps, "db" | "getSignedInAccount">,
  accessToken: string,
  productId: string,
): Promise<CheckProductResult> {
  const account = await signedInAdmin(deps, accessToken);
  if (!account) {
    return { status: "not_signed_in" };
  }
  // 商品の id は、フォームから受け取る。形の違う値は、データベースが誤りを返すため、先に除く。
  if (!UUID_PATTERN.test(productId)) {
    return { status: "not_found" };
  }
  const { data, error } = await deps.db.rpc("product_admin_check", {
    p_session_id: account.sessionId,
    p_auth_user_id: account.authUserId,
    p_product_id: productId,
  });
  if (error) {
    throw error;
  }
  switch (data) {
    case "checked":
    case "already_checked":
    case "not_found":
      return { status: data };
    case "not_published":
      // 下書きは、管理者が読めない商品である。記録にない商品と同じに扱う。
      return { status: "not_found" };
    case "rejected":
      return { status: "not_signed_in" };
    default:
      throw new Error(`商品を確認済みにした結果が分かりません: ${data}`);
  }
}

// 管理者が、商品について気づいた点を、生産者に伝える。内容は、画面に入れられた文字のまま受け取り、ここで形を直す。
export async function sendProductNote(
  deps: Pick<ProductCheckDeps, "db" | "getSignedInAccount">,
  accessToken: string,
  productId: string,
  bodyInput: string,
): Promise<SendProductNoteResult> {
  const account = await signedInAdmin(deps, accessToken);
  if (!account) {
    return { status: "not_signed_in" };
  }
  if (!UUID_PATTERN.test(productId)) {
    return { status: "not_found" };
  }
  const body = normalizeProductAdminNote(bodyInput);
  if (body === null) {
    return { status: "invalid_body" };
  }
  const { data, error } = await deps.db.rpc("product_admin_send_note", {
    p_session_id: account.sessionId,
    p_auth_user_id: account.authUserId,
    p_product_id: productId,
    p_body: body,
  });
  if (error) {
    throw error;
  }
  switch (data.status) {
    case "sent":
      return { status: "sent", notificationIds: data.notification_ids ?? [] };
    case "already_open":
    case "invalid_body":
    case "not_found":
    case "not_published":
    case "hidden":
    case "removed":
      return { status: data.status };
    case "rejected":
      return { status: "not_signed_in" };
    default:
      throw new Error(`気づいた点を伝えた結果が分かりません: ${data.status}`);
  }
}

// 管理者が、伝えた気づいた点を終える(「確認した」)。生産者の画面の案内が消える。
// noteId は、管理者の画面が示していた、気づいた点の記録の id である。その記録だけを終える。
// 画面を開いている間に、ほかの管理者が、その記録を終えて、新しく伝えた気づいた点は、終えない(not_open を返す)。
export async function closeProductNote(
  deps: Pick<ProductCheckDeps, "db" | "getSignedInAccount">,
  accessToken: string,
  productId: string,
  noteId: string,
): Promise<CloseProductNoteResult> {
  const account = await signedInAdmin(deps, accessToken);
  if (!account) {
    return { status: "not_signed_in" };
  }
  if (!UUID_PATTERN.test(productId)) {
    return { status: "not_found" };
  }
  // 記録の id も、フォームから受け取る。形の違う値は、終えていない記録を指さない。
  if (!UUID_PATTERN.test(noteId)) {
    return { status: "not_open" };
  }
  const { data, error } = await deps.db.rpc("product_admin_close_note", {
    p_session_id: account.sessionId,
    p_auth_user_id: account.authUserId,
    p_product_id: productId,
    p_note_id: noteId,
  });
  if (error) {
    throw error;
  }
  switch (data) {
    case "closed":
    case "not_open":
    case "not_found":
      return { status: data };
    case "rejected":
      return { status: "not_signed_in" };
    default:
      throw new Error(`気づいた点を終えた結果が分かりません: ${data}`);
  }
}

// 管理者の「商品管理」のページ(SCR-049)に並べる件数の上限。これより多いときは、全体の件数を示し、
// 確認して減らしてから、残りを見る。
export const ADMIN_PRODUCT_CHECK_LIST_SIZE = 20;

// 新しく公開した商品のうち、まだ確認していないものの1件。
export type UncheckedProduct = {
  productId: string;
  producerId: string;
  // 生産者の表示名。ないときは、特定商取引法に基づく表記の氏名(名称)。どちらもないときは null。
  producerName: string | null;
  name: string;
  photoPath: string | null;
  salesStopped: boolean;
  stock: number;
  publishedAt: string;
};

// 新しく公開した商品のうち、まだ確認していないものを、公開した日時の古い順に返す(SCR-049)。total は、全体の件数。
// その人のセッションでデータベースを呼ぶ(AUTH-040)。ログインを終えた管理者でないときは、空の一覧になる。
export async function listUncheckedProducts(
  deps: Pick<ProductCheckDeps, "createUserClient">,
  accessToken: string,
): Promise<{ products: UncheckedProduct[]; total: number }> {
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("product_admin_list_unchecked", {
      p_limit: ADMIN_PRODUCT_CHECK_LIST_SIZE,
      p_offset: 0,
    });
  if (error) {
    throw error;
  }
  return {
    products: data.map((row) => ({
      productId: row.id,
      producerId: row.producer_id,
      // データベースの関数が返す表の列は、型では空でないものとして作られる。空のことがある列を、null として扱う。
      producerName: (row.producer_name as string | null) ?? null,
      name: row.name,
      photoPath: (row.photo_path as string | null) ?? null,
      salesStopped: row.sales_stopped,
      stock: row.stock,
      publishedAt: row.published_at,
    })),
    total: data[0]?.total_count ?? 0,
  };
}

// 気づいた点を伝えて、まだ終えていない商品の1件。
export type NotedProduct = {
  productId: string;
  producerId: string;
  producerName: string | null;
  producerRemoved: boolean;
  name: string;
  photoPath: string | null;
  status: "published" | "archived";
  salesStopped: boolean;
  stock: number;
  hiddenAt: string | null;
  // 伝えた内容と、伝えた日時。
  body: string;
  sentAt: string;
  // 伝えたあとに、生産者が商品を変えた日時。変えていないときは null。
  editedAt: string | null;
};

// 気づいた点を伝えて、まだ終えていない商品を返す(SCR-049)。生産者が商品を変えたものを先に並べる。total は、全体の件数。
// onlyEdited が true のときは、伝えたあとに生産者が商品を変えた商品だけを返す(ダッシュボードの件数から開いたとき)。
export async function listNotedProducts(
  deps: Pick<ProductCheckDeps, "createUserClient">,
  accessToken: string,
  options: { onlyEdited: boolean } = { onlyEdited: false },
): Promise<{ products: NotedProduct[]; total: number }> {
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("product_admin_list_open_notes", {
      p_only_edited: options.onlyEdited,
      p_limit: ADMIN_PRODUCT_CHECK_LIST_SIZE,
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
      body: row.body,
      sentAt: row.sent_at,
      editedAt: (row.edited_at as string | null) ?? null,
    })),
    total: data[0]?.total_count ?? 0,
  };
}

// 商品の詳細(SCR-049)に示す、確認と、気づいた点の記録。
export type ProductCheckState = {
  // 確認した日時と、確認した管理者。まだ確認していないときは null。管理者のアカウントが消えているときは、checkedByEmail が null。
  check: { checkedAt: string; checkedByEmail: string | null } | null;
  // 気づいた点の記録(伝えた日時の新しい順)。closedAt が null のものは、まだ終えていない(1件まで)。
  notes: ProductAdminNote[];
};

export type ProductAdminNote = {
  // 記録の id。終えるときに渡す。
  noteId: string;
  sentAt: string;
  sentByEmail: string | null;
  body: string;
  closedAt: string | null;
  closedByEmail: string | null;
  // 終えていない記録で、伝えたあとに、生産者が商品を変えた日時。変えていないときと、終えた記録では null。
  editedAt: string | null;
};

// 商品の、確認した記録と、気づいた点の記録を返す(SCR-049)。管理者だけが読める。
export async function getProductCheckState(
  deps: Pick<ProductCheckDeps, "createUserClient">,
  accessToken: string,
  productId: string,
): Promise<ProductCheckState> {
  if (!UUID_PATTERN.test(productId)) {
    return { check: null, notes: [] };
  }
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("product_admin_list_check_records", { p_product_id: productId });
  if (error) {
    throw error;
  }
  const state: ProductCheckState = { check: null, notes: [] };
  for (const row of data) {
    const recordedByEmail = (row.recorded_by_email as string | null) ?? null;
    if (row.kind === "check") {
      state.check = {
        checkedAt: row.recorded_at,
        checkedByEmail: recordedByEmail,
      };
    } else if (row.kind === "note") {
      state.notes.push({
        noteId: row.note_id,
        sentAt: row.recorded_at,
        sentByEmail: recordedByEmail,
        body: row.body,
        closedAt: (row.closed_at as string | null) ?? null,
        closedByEmail: (row.closed_by_email as string | null) ?? null,
        editedAt: (row.edited_at as string | null) ?? null,
      });
    } else {
      throw new Error(`商品の確認の記録の種類が分かりません: ${row.kind}`);
    }
  }
  return state;
}

// ダッシュボード(SCR-046)の「対応が必要なもの」に示す件数(FR-136)。
// unchecked: 新しく公開した商品のうち、まだ確認していないものの数。
// notesEdited: 気づいた点を伝えたあとに、生産者が編集した商品の数。
export type ProductCheckCounts = { unchecked: number; notesEdited: number };

export async function countProductChecks(
  deps: Pick<ProductCheckDeps, "createUserClient">,
  accessToken: string,
): Promise<ProductCheckCounts> {
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("product_admin_count_checks");
  if (error) {
    throw error;
  }
  return {
    unchecked: data[0]?.unchecked ?? 0,
    notesEdited: data[0]?.notes_edited ?? 0,
  };
}

// 生産者に届いている(終えていない)気づいた点の1件。
export type OwnProductNote = {
  productId: string;
  body: string;
  sentAt: string;
};

// 生産者が、自分の商品に届いている、終えていない気づいた点を読む(SCR-037、SCR-038、お知らせ)。
// その人のセッションで読み、生産者の id でも絞る。productIds を渡すと、その商品の分だけを返す。
// 終えた記録は、行ごとの決まりで読めない。伝えた日時の古い順に返す。
export async function listOwnProductNotes(
  deps: Pick<ProductCheckDeps, "createUserClient">,
  owner: { accessToken: string; producerId: string },
  productIds?: string[],
): Promise<OwnProductNote[]> {
  const ids = productIds?.filter((id) => UUID_PATTERN.test(id));
  if (ids && ids.length === 0) {
    return [];
  }
  let query = deps
    .createUserClient(owner.accessToken)
    .from("product_admin_notes")
    .select("product_id, body, sent_at")
    .eq("producer_id", owner.producerId)
    .is("closed_at", null);
  if (ids) {
    query = query.in("product_id", ids);
  }
  const { data, error } = await query.order("sent_at", { ascending: true });
  if (error) {
    throw error;
  }
  return data.map((row) => ({
    productId: row.product_id,
    body: row.body,
    sentAt: row.sent_at,
  }));
}

// 生産者の「お知らせ」のページに並べる、気づいた点が届いている商品の1件。name は、今の商品の名前。
export type OwnNotedProduct = {
  productId: string;
  name: string | null;
  sentAt: string;
};

// 生産者の「お知らせ」のページに並べる、気づいた点が届いている商品を返す(伝えた日時の古い順)。
// 内容は返さない(内容は、商品の一覧と、商品の更新の画面に示す)。
// 管理者が公開停止にしている商品は、返さない(公開停止の案内だけを示すため)。
export async function listOwnNotedProducts(
  deps: Pick<ProductCheckDeps, "createUserClient">,
  owner: { accessToken: string; producerId: string },
): Promise<OwnNotedProduct[]> {
  const notes = await listOwnProductNotes(deps, owner);
  if (notes.length === 0) {
    return [];
  }
  const { data, error } = await deps
    .createUserClient(owner.accessToken)
    .from("products")
    .select("id, name, hidden_at")
    .eq("producer_id", owner.producerId)
    .in(
      "id",
      notes.map((note) => note.productId),
    );
  if (error) {
    throw error;
  }
  const products = new Map(data.map((row) => [row.id, row]));
  return notes.flatMap((note) => {
    const product = products.get(note.productId);
    return product && product.hidden_at === null
      ? [{ productId: note.productId, name: product.name, sentAt: note.sentAt }]
      : [];
  });
}

// 気づいた点を伝える通知の宛先と、伝える中身。中身は、記録から読む。
// 商品の名前と内容は、記録したときの値である(送り直しでも同じ文面にするため。IF-105)。
// 宛先は、生産者の会員のメールアドレスである。読めないとき(退会した会員)は null を返し、メールを送らない。
export type ProductAdminNoteRecipient = {
  to: string;
  productId: string;
  productName: string;
  body: string;
};

export async function getProductAdminNoteRecipient(
  deps: {
    db: Db;
    // 生産者のメールアドレスは「生産者」が読む(SYS-043)。
    getProducerRecipient: (
      producerId: string,
    ) => Promise<{ to: string } | null>;
  },
  notificationId: string,
): Promise<ProductAdminNoteRecipient | null> {
  const { data: record, error } = await deps.db
    .from("product_admin_notes")
    .select("body, product_id, product_name, producer_id")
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
    productId: record.product_id,
    productName: record.product_name,
    body: record.body,
  };
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
