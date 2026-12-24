import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";
import { characterLength } from "@/lib/text-length";
import type { SignedInAccount } from "@/modules/account";
import type {
  PublicProductCardRow,
  PublicProductSummary,
} from "@/modules/product";

// トップページのセクション(Issue #436)。管理者が、見出しを付けて選んだ商品か森びとの並びを、トップページ(SCR-061)に示す。
// セクションのデータを持つのは「管理者の機能」である(基本設計書の SYS-041)。
// 書き込み: Next.js のアプリが、この画面がログインを終えた管理者かを確かめてから(AUTH-030)、シークレットキーでデータベースの関数を呼ぶ(AUTH-041)。
// データベースの関数も、この画面のセッションが、外されていない管理者かを、もう一度確かめる(SYS-018)。
// 片方の確かめに誤りがあっても、管理者でない人に、トップページの内容を変えさせないためである(NFR-011)。
// トップページの読み取り: ログインしていない人の立場で、読み取り用の関数だけを呼ぶ(AUTH-040)。返るのは、商品の一覧に出ている商品と、
// ページを公開している森びとだけである。出してよいかは、データベースの関数が、商品の一覧と森びとの一覧と同じ条件で決める。
// トップページのセクションに並べるのは、商品とサービスである。森びとを選んだセクションでは、森びとの顔やロゴ(プロフィール画像)ではなく、
// カバー画像(売っているものやサービスの画像)を見せる。予約(サービスを商品として売る機能)を作るまでは、サービスだけの森びとを、
// この形でトップページに出す(議事録_2026_1225)。

type Db = SupabaseClient<Database>;

export type HomeSectionDeps = {
  db: Db;
  createUserClient: (accessToken: string) => Db;
  createPublicClient: () => Db;
  getSignedInAccount: (accessToken: string) => Promise<SignedInAccount | null>;
  // 商品の行を、カードの項目にする処理。商品と送料のモジュールのものを使う(商品の一覧と、同じ項目にするため)。
  toProductSummary: (row: PublicProductCardRow) => PublicProductSummary;
};

// 上限。データベースの表の決まりと関数(supabase/migrations/20261225090000_home_sections.sql)と同じにする(SYS-017)。
export const HOME_SECTIONS_MAX = 10;
export const HOME_SECTION_ITEMS_MAX = 24;
export const HOME_SECTION_HEADING_MAX_LENGTH = 40;
export const HOME_SECTION_NOTE_MAX_LENGTH = 80;
// トップページで、1つのセクションに出すカードの数。これより多いときは、「もっと見る」で、すべてを並べたページに移る。
export const HOME_SECTION_PREVIEW_COUNT = 8;

export type HomeSectionKind = "product" | "producer";

function toKind(value: string): HomeSectionKind {
  if (value !== "product" && value !== "producer") {
    throw new Error(`セクションの種類が分かりません: ${value}`);
  }
  return value;
}

export type HomeSectionTextField = "heading" | "note";

// 画面に入れられた見出しと一言を、保存する形に直す。前後の空白を除く。
// 見出しが空のとき、上限を超えるとき、改行があるときは、誤りのある欄を返す。
export function normalizeHomeSectionText(input: {
  heading: string;
  note: string;
}):
  | { ok: true; heading: string; note: string }
  | { ok: false; fields: HomeSectionTextField[] } {
  const heading = input.heading.trim();
  const note = input.note.trim();
  const fields: HomeSectionTextField[] = [];
  if (
    heading.length === 0 ||
    characterLength(heading) > HOME_SECTION_HEADING_MAX_LENGTH ||
    /[\r\n]/.test(heading)
  ) {
    fields.push("heading");
  }
  if (
    characterLength(note) > HOME_SECTION_NOTE_MAX_LENGTH ||
    /[\r\n]/.test(note)
  ) {
    fields.push("note");
  }
  return fields.length > 0
    ? { ok: false, fields }
    : { ok: true, heading, note };
}

// 書き込みの結果。
// not_signed_in: この画面は、ログインを終えた管理者のセッションではない。
// invalid: 見出しか一言の形が違う(fields は、誤りのある欄)。並べ替えでは、位置が、1 から数までにない。
// not_found: 記録にないセクション、または、並べたもの。
// limit_reached: セクションは10個まで、1つのセクションに並べるのは24件まで。
// already_added: すでに入っている。not_listed: 一覧に出ていない商品か森びと(記録にない id も、これになる)。
// unchanged: すでにその位置にある。
export type CreateHomeSectionResult =
  | { status: "saved"; sectionId: string }
  | { status: "invalid"; fields: HomeSectionTextField[] }
  | { status: "limit_reached" | "not_signed_in" };

export type UpdateHomeSectionResult =
  | { status: "saved" | "not_found" | "not_signed_in" }
  | { status: "invalid"; fields: HomeSectionTextField[] };

export type DeleteHomeSectionResult = {
  status: "deleted" | "not_found" | "not_signed_in";
};

export type MoveHomeSectionResult = {
  status: "moved" | "unchanged" | "invalid" | "not_found" | "not_signed_in";
};

export type AddHomeSectionItemResult = {
  status:
    | "added"
    | "already_added"
    | "limit_reached"
    | "not_listed"
    | "not_found"
    | "not_signed_in";
};

export type RemoveHomeSectionItemResult = {
  status: "removed" | "not_found" | "not_signed_in";
};

type WriteDeps = Pick<HomeSectionDeps, "db" | "getSignedInAccount">;

// この画面が、ログインを終えた管理者のセッションかを確かめ、データベースの関数に渡す値を返す。
async function signedInAdmin(
  deps: WriteDeps,
  accessToken: string,
): Promise<{ p_session_id: string; p_auth_user_id: string } | null> {
  const account = await deps.getSignedInAccount(accessToken);
  return account?.accountKind === "admin"
    ? { p_session_id: account.sessionId, p_auth_user_id: account.authUserId }
    : null;
}

// データベースの関数が返した文字を、決めてある結果のどれかとして読む。rejected は、not_signed_in にする。
// 決めていない文字が返ったときは、誤りにする(データベースの関数と、このファイルの食い違いを、黙って通さないため)。
function readStatus<S extends string>(
  operation: string,
  value: string | null,
  allowed: readonly S[],
): S | "not_signed_in" {
  if (value === "rejected") {
    return "not_signed_in";
  }
  const found = allowed.find((status) => status === value);
  if (found === undefined) {
    throw new Error(`${operation} の結果が分かりません: ${value}`);
  }
  return found;
}

// セクションを作る。順は、いちばん後ろになる。種類(商品か森びと)は、作ったあとは変えられない。
export async function createHomeSection(
  deps: WriteDeps,
  accessToken: string,
  input: { kind: string; heading: string; note: string },
): Promise<CreateHomeSectionResult> {
  const admin = await signedInAdmin(deps, accessToken);
  if (admin === null) {
    return { status: "not_signed_in" };
  }
  const text = normalizeHomeSectionText(input);
  if (!text.ok) {
    return { status: "invalid", fields: text.fields };
  }
  // 種類は、画面の選択肢から受け取る。選択肢にない値は、送信を書き換えたときだけに届く。
  if (input.kind !== "product" && input.kind !== "producer") {
    return { status: "invalid", fields: [] };
  }
  const { data, error } = await deps.db.rpc("admin_create_home_section", {
    ...admin,
    p_kind: input.kind,
    p_heading: text.heading,
    p_note: text.note,
  });
  if (error) {
    throw error;
  }
  const status = readStatus("セクションを作る操作", data.status, [
    "saved",
    "invalid",
    "limit_reached",
  ]);
  if (status === "saved") {
    if (data.section_id === null) {
      throw new Error("作ったセクションの id が返りませんでした");
    }
    return { status, sectionId: data.section_id };
  }
  return status === "invalid" ? { status, fields: [] } : { status };
}

// セクションの見出しと一言を変える。
export async function updateHomeSection(
  deps: WriteDeps,
  accessToken: string,
  sectionId: string,
  input: { heading: string; note: string },
): Promise<UpdateHomeSectionResult> {
  const admin = await signedInAdmin(deps, accessToken);
  if (admin === null) {
    return { status: "not_signed_in" };
  }
  // id は、フォームから受け取る。形の違う値は、データベースが誤りを返すため、先に除く(下の操作も同じ)。
  if (!UUID_PATTERN.test(sectionId)) {
    return { status: "not_found" };
  }
  const text = normalizeHomeSectionText(input);
  if (!text.ok) {
    return { status: "invalid", fields: text.fields };
  }
  const { data, error } = await deps.db.rpc("admin_update_home_section", {
    ...admin,
    p_section_id: sectionId,
    p_heading: text.heading,
    p_note: text.note,
  });
  if (error) {
    throw error;
  }
  const status = readStatus("セクションを変える操作", data, [
    "saved",
    "invalid",
    "not_found",
  ]);
  return status === "invalid" ? { status, fields: [] } : { status };
}

// セクションを削除する。並べたものの登録も消える。商品と森びとは、消えない。
export async function deleteHomeSection(
  deps: WriteDeps,
  accessToken: string,
  sectionId: string,
): Promise<DeleteHomeSectionResult> {
  const admin = await signedInAdmin(deps, accessToken);
  if (admin === null) {
    return { status: "not_signed_in" };
  }
  if (!UUID_PATTERN.test(sectionId)) {
    return { status: "not_found" };
  }
  const { data, error } = await deps.db.rpc("admin_delete_home_section", {
    ...admin,
    p_section_id: sectionId,
  });
  if (error) {
    throw error;
  }
  return {
    status: readStatus("セクションを削除する操作", data, [
      "deleted",
      "not_found",
    ]),
  };
}

// 位置(1 から数える)が、データベースの関数に渡せる数かを確かめる。範囲(1 から数まで)は、データベースの関数が確かめる。
function isPosition(position: number): boolean {
  return Number.isSafeInteger(position) && position >= 1;
}

const MOVE_STATUSES = ["moved", "unchanged", "invalid", "not_found"] as const;

// セクションを、並びの position 番目(1 から数える)に動かす。
export async function moveHomeSection(
  deps: WriteDeps,
  accessToken: string,
  sectionId: string,
  position: number,
): Promise<MoveHomeSectionResult> {
  const admin = await signedInAdmin(deps, accessToken);
  if (admin === null) {
    return { status: "not_signed_in" };
  }
  if (!UUID_PATTERN.test(sectionId)) {
    return { status: "not_found" };
  }
  if (!isPosition(position)) {
    return { status: "invalid" };
  }
  const { data, error } = await deps.db.rpc("admin_move_home_section", {
    ...admin,
    p_section_id: sectionId,
    p_position: position,
  });
  if (error) {
    throw error;
  }
  return {
    status: readStatus("セクションを並べ替える操作", data, MOVE_STATUSES),
  };
}

// セクションに、商品か森びとを足す。順は、いちばん後ろになる。targetId は、セクションの種類に合わせて、商品か森びとの id として読まれる。
// 足せるのは、今、商品の一覧か森びとの一覧に出ているものだけである。
export async function addHomeSectionItem(
  deps: WriteDeps,
  accessToken: string,
  sectionId: string,
  targetId: string,
): Promise<AddHomeSectionItemResult> {
  const admin = await signedInAdmin(deps, accessToken);
  if (admin === null) {
    return { status: "not_signed_in" };
  }
  if (!UUID_PATTERN.test(sectionId)) {
    return { status: "not_found" };
  }
  if (!UUID_PATTERN.test(targetId)) {
    return { status: "not_listed" };
  }
  const { data, error } = await deps.db.rpc("admin_add_home_section_item", {
    ...admin,
    p_section_id: sectionId,
    p_target_id: targetId,
  });
  if (error) {
    throw error;
  }
  return {
    status: readStatus("セクションに足す操作", data, [
      "added",
      "already_added",
      "limit_reached",
      "not_listed",
      "not_found",
    ]),
  };
}

// セクションから、並べたものを外す。商品と森びとは、消えない。
export async function removeHomeSectionItem(
  deps: WriteDeps,
  accessToken: string,
  itemId: string,
): Promise<RemoveHomeSectionItemResult> {
  const admin = await signedInAdmin(deps, accessToken);
  if (admin === null) {
    return { status: "not_signed_in" };
  }
  if (!UUID_PATTERN.test(itemId)) {
    return { status: "not_found" };
  }
  const { data, error } = await deps.db.rpc("admin_remove_home_section_item", {
    ...admin,
    p_item_id: itemId,
  });
  if (error) {
    throw error;
  }
  return {
    status: readStatus("セクションから外す操作", data, [
      "removed",
      "not_found",
    ]),
  };
}

// 並べたものを、そのセクションの中で、position 番目(1 から数える)に動かす。
export async function moveHomeSectionItem(
  deps: WriteDeps,
  accessToken: string,
  itemId: string,
  position: number,
): Promise<MoveHomeSectionResult> {
  const admin = await signedInAdmin(deps, accessToken);
  if (admin === null) {
    return { status: "not_signed_in" };
  }
  if (!UUID_PATTERN.test(itemId)) {
    return { status: "not_found" };
  }
  if (!isPosition(position)) {
    return { status: "invalid" };
  }
  const { data, error } = await deps.db.rpc("admin_move_home_section_item", {
    ...admin,
    p_item_id: itemId,
    p_position: position,
  });
  if (error) {
    throw error;
  }
  return {
    status: readStatus("セクションの中を並べ替える操作", data, MOVE_STATUSES),
  };
}

// 管理者の画面のセクションの一覧の1件。
export type AdminHomeSection = {
  sectionId: string;
  kind: HomeSectionKind;
  heading: string;
  note: string;
  // 登録した数と、そのうち、今トップページに出ている数。
  itemCount: number;
  listedCount: number;
};

// 管理者の画面の、セクションに並べたものの1件。
export type AdminHomeSectionItem = {
  itemId: string;
  // 商品か森びとの id。
  targetId: string;
  // 商品の名前か、森びとの表示名(ないときは空の文字)。
  name: string;
  // 商品の1枚目の写真か、森びとのカバー画像(トップページに出す画像と同じ)。ないときは null。
  photoPath: string | null;
  // 今、商品の一覧か森びとの一覧に出ているか。出ていないものは、トップページに出ない。
  listed: boolean;
};

// 管理者の画面のセクションの一覧を、トップページに並ぶ順に返す(出すものが1件もないセクションも返す)。
// その人のセッションでデータベースを呼ぶ(AUTH-040)。ログインを終えた管理者でないときは、空の一覧になる。
export async function listHomeSections(
  deps: Pick<HomeSectionDeps, "createUserClient">,
  accessToken: string,
): Promise<AdminHomeSection[]> {
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("admin_list_home_sections");
  if (error) {
    throw error;
  }
  return data.map((row) => ({
    sectionId: row.section_id,
    kind: toKind(row.kind),
    heading: row.heading,
    note: row.note,
    itemCount: row.item_count,
    listedCount: row.listed_count,
  }));
}

// 管理者の画面の、セクション1つと、並べたもの(並ぶ順)を返す。記録にないセクションと、ログインを終えた管理者でないときは、null を返す。
export async function getHomeSection(
  deps: Pick<HomeSectionDeps, "createUserClient">,
  accessToken: string,
  sectionId: string,
): Promise<{
  section: AdminHomeSection;
  items: AdminHomeSectionItem[];
} | null> {
  if (!UUID_PATTERN.test(sectionId)) {
    return null;
  }
  // データベースは、id を小文字で返す。大文字で書かれた id でも、同じセクションを見つける。
  const id = sectionId.toLowerCase();
  const section = (await listHomeSections(deps, accessToken)).find(
    (candidate) => candidate.sectionId === id,
  );
  if (section === undefined) {
    return null;
  }
  const { data, error } = await deps
    .createUserClient(accessToken)
    .rpc("admin_list_home_section_items", { p_section_id: sectionId });
  if (error) {
    throw error;
  }
  return {
    section,
    items: data.map((row) => ({
      itemId: row.item_id,
      targetId: row.target_id,
      name: row.name,
      // データベースの関数が返す表の列は、型では空でないものとして作られる。空のことがある列を、null として扱う。
      photoPath: (row.photo_path as string | null) ?? null,
      listed: row.listed,
    })),
  };
}

// セクションに並べる森びとの、カードに示す項目。
export type HomeSectionProducer = {
  producerId: string;
  displayName: string;
  // 売っているもの(FR-332)。
  offerings: string;
  // 紹介文の冒頭(改行を空白にした、120文字まで)。
  introductionHead: string;
  // カバー画像(売っているものやサービスの画像)の場所。
  coverPhotoPath: string;
  // プロフィール画像の場所(店の名前の横に、小さく示す)。
  profilePhotoPath: string;
};

// トップページに出すセクション。total は、そのセクションで出せるものの全体の数である(カードの数より多いときに、「もっと見る」を出す)。
export type PublicHomeSection = {
  sectionId: string;
  heading: string;
  note: string;
  total: number;
} & (
  | { kind: "product"; products: PublicProductSummary[] }
  | { kind: "producer"; producers: HomeSectionProducer[] }
);

type PublicReadDeps = Pick<
  HomeSectionDeps,
  "createPublicClient" | "toProductSummary"
>;

// セクションと、そこに出すものを読み、セクションごとにまとめる。sectionId が null のときは、すべてのセクションを読む。
async function readPublicSections(
  deps: PublicReadDeps,
  sectionId: string | null,
  perSection: number,
): Promise<PublicHomeSection[]> {
  const db = deps.createPublicClient();
  const args = {
    // 関数は、すべてのセクションを読むときに null を受け取る。作られた型は null を許さないため、型を合わせる。
    p_section_id: sectionId as string,
    p_per_section: perSection,
  };
  const [sections, products, producers] = await Promise.all([
    db.rpc("admin_list_home_sections_public"),
    db.rpc("admin_list_home_section_products_public", args),
    db.rpc("admin_list_home_section_producers_public", args),
  ]);
  if (sections.error) {
    throw sections.error;
  }
  if (products.error) {
    throw products.error;
  }
  if (producers.error) {
    throw producers.error;
  }

  const result: PublicHomeSection[] = [];
  for (const section of sections.data) {
    if (sectionId !== null && section.section_id !== sectionId) {
      continue;
    }
    const base = {
      sectionId: section.section_id,
      heading: section.heading,
      note: section.note,
    };
    // 行は、データベースの関数が、セクションの中の順に返す。
    if (toKind(section.kind) === "product") {
      const rows = products.data.filter(
        (row) => row.section_id === section.section_id,
      );
      // 3つの読み取りの間に、出すものがなくなったセクションは、出さない。
      if (rows.length > 0) {
        result.push({
          ...base,
          kind: "product",
          products: rows.map(deps.toProductSummary),
          total: rows[0].section_total,
        });
      }
    } else {
      const rows = producers.data.filter(
        (row) => row.section_id === section.section_id,
      );
      if (rows.length > 0) {
        result.push({
          ...base,
          kind: "producer",
          producers: rows.map((row) => ({
            producerId: row.producer_id,
            displayName: row.display_name,
            offerings: row.offerings,
            introductionHead: row.introduction_head,
            coverPhotoPath: row.cover_photo_path,
            profilePhotoPath: row.profile_photo_path,
          })),
          total: rows[0].section_total,
        });
      }
    }
  }
  return result;
}

// トップページ(SCR-061)に出すセクションを、管理者が決めた順に返す。1つのセクションのカードは8件までで、出すものが1件もないセクションは返さない。
export function listPublicHomeSections(
  deps: PublicReadDeps,
): Promise<PublicHomeSection[]> {
  return readPublicSections(deps, null, HOME_SECTION_PREVIEW_COUNT);
}

// セクションのすべてを並べるページ(「もっと見る」の先)に出す、セクション1つを返す。
// 記録にないセクション、出すものが1件もないセクション、id の形でない値には、null を返す。
export async function getPublicHomeSection(
  deps: PublicReadDeps,
  sectionId: string,
): Promise<PublicHomeSection | null> {
  if (!UUID_PATTERN.test(sectionId)) {
    return null;
  }
  const sections = await readPublicSections(
    deps,
    sectionId.toLowerCase(),
    HOME_SECTION_ITEMS_MAX,
  );
  return sections[0] ?? null;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
