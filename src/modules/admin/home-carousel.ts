import { randomUUID } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import {
  deleteUnusedPhotos,
  type PhotoUpload,
  publicPhotoUrl,
} from "@/lib/photo-storage";
import type { Database } from "@/lib/supabase/database.types";
import { characterLength } from "@/lib/text-length";
import type { SignedInAccount } from "@/modules/account";

// トップページのカルーセル(Issue #448)。管理者が登録した画像を、トップページ(SCR-061)のいちばん上に、横に流して示す。
// カルーセルのデータを持つのは「管理者の機能」である(基本設計書の SYS-041)。
// 画像そのものは、Supabase のファイルの保存に置き、表は場所だけを持つ(SYS-015、SYS-025)。
// 書き込み: Next.js のアプリが、この画面がログインを終えた管理者かを確かめてから(AUTH-030)、シークレットキーでデータベースの関数を呼ぶ(AUTH-041)。
// データベースの関数も、この画面のセッションが、外されていない管理者かを、もう一度確かめる(SYS-018)。
// トップページの読み取り: ログインしていない人の立場で、読み取り用の関数だけを呼ぶ(AUTH-040)。

type Db = SupabaseClient<Database>;

export type HomeCarouselDeps = {
  db: Db;
  createUserClient: (accessToken: string) => Db;
  createPublicClient: () => Db;
  getSignedInAccount: (accessToken: string) => Promise<SignedInAccount | null>;
  // このサイトの URL(環境変数 SITE_URL)。移る先に、このサイトのページの URL が貼られたときに、道だけを取り出すために使う。
  siteUrl: string;
};

// データベースの決まり(storage.buckets の home-carousel-photos)と同じ名前にする。
export const HOME_CAROUSEL_PHOTO_BUCKET = "home-carousel-photos";

// 上限。データベースの表の決まりと関数(supabase/migrations/20261225150000_home_carousel.sql)と同じにする(SYS-017)。
export const HOME_CAROUSEL_SLIDES_MAX = 8;
export const HOME_CAROUSEL_HEADING_MAX_LENGTH = 20;
export const HOME_CAROUSEL_NOTE_MAX_LENGTH = 30;
export const HOME_CAROUSEL_LINK_MAX_LENGTH = 200;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PHOTO_PATH_PATTERN = /^[0-9a-f-]{36}\.jpg$/;
// このサイトの中の道。「/」で始まり、2文字目が「/」でなく、「\」、空白、制御文字を含まない(データベースの表の決まりと同じ)。
const LINK_PATH_PATTERN = /^\/[^/\\\s\p{Cc}][^\\\s\p{Cc}]*$/u;

export type HomeCarouselField = "photoPath" | "heading" | "note" | "linkPath";

export type HomeCarouselInput = {
  photoPath: string;
  heading: string;
  note: string;
  // 押したときに移る先。このサイトのページの URL か、「/」で始まる道。
  link: string;
};

// 移る先を、保存する形(このサイトの中の道)に直す。直せないときは null を返す。
// 管理者は、移る先のページをブラウザーで開き、アドレスを写して貼る。このサイトの URL のときは、道だけを取り出す。
// ほかのサイトの URL は、受け付けない(カルーセルから、サイトの外へ出さないため)。
export function normalizeHomeCarouselLink(
  link: string,
  siteUrl: string,
): string | null {
  const value = link.trim();
  let path = value;
  if (/^https?:\/\//i.test(value)) {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return null;
    }
    if (url.origin !== new URL(siteUrl).origin) {
      return null;
    }
    path = `${url.pathname}${url.search}${url.hash}`;
  }
  return characterLength(path) <= HOME_CAROUSEL_LINK_MAX_LENGTH &&
    LINK_PATH_PATTERN.test(path)
    ? path
    : null;
}

// 画面に入れられた値を、保存する形に直す。前後の空白を除く。誤りがあるときは、誤りのある欄を返す。
export function normalizeHomeCarouselInput(
  input: HomeCarouselInput,
  siteUrl: string,
):
  | {
      ok: true;
      photoPath: string;
      heading: string;
      note: string;
      linkPath: string;
    }
  | { ok: false; fields: HomeCarouselField[] } {
  const heading = input.heading.trim();
  const note = input.note.trim();
  const linkPath = normalizeHomeCarouselLink(input.link, siteUrl);
  const fields: HomeCarouselField[] = [];
  if (!PHOTO_PATH_PATTERN.test(input.photoPath)) {
    fields.push("photoPath");
  }
  if (
    heading.length === 0 ||
    characterLength(heading) > HOME_CAROUSEL_HEADING_MAX_LENGTH ||
    /[\r\n]/.test(heading)
  ) {
    fields.push("heading");
  }
  if (
    characterLength(note) > HOME_CAROUSEL_NOTE_MAX_LENGTH ||
    /[\r\n]/.test(note)
  ) {
    fields.push("note");
  }
  if (linkPath === null) {
    fields.push("linkPath");
  }
  return fields.length > 0 || linkPath === null
    ? { ok: false, fields }
    : { ok: true, photoPath: input.photoPath, heading, note, linkPath };
}

// 書き込みの結果。
// not_signed_in: この画面は、ログインを終えた管理者のセッションではない。
// invalid: 入力の形が違う(fields は、誤りのある欄)。並べ替えでは、位置が、1 から数までにない。
// photo_missing: 画像が、ファイルの保存にない(送り終えていない、または、送ってから時間がたった)。
// not_found: 記録にない画像。limit_reached: 画像は8枚まで。unchanged: すでにその位置にある。
export type CreateHomeCarouselSlideResult =
  | { status: "saved"; slideId: string }
  | { status: "invalid"; fields: HomeCarouselField[] }
  | { status: "photo_missing" | "limit_reached" | "not_signed_in" };

export type UpdateHomeCarouselSlideResult =
  | { status: "saved" | "photo_missing" | "not_found" | "not_signed_in" }
  | { status: "invalid"; fields: HomeCarouselField[] };

export type DeleteHomeCarouselSlideResult = {
  status: "deleted" | "not_found" | "not_signed_in";
};

export type MoveHomeCarouselSlideResult = {
  status: "moved" | "unchanged" | "invalid" | "not_found" | "not_signed_in";
};

type WriteDeps = Pick<
  HomeCarouselDeps,
  "db" | "getSignedInAccount" | "siteUrl"
>;

// この画面が、ログインを終えた管理者のセッションかを確かめ、データベースの関数に渡す値を返す。
async function signedInAdmin(
  deps: Pick<HomeCarouselDeps, "getSignedInAccount">,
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

// 画像を1枚送るための URL を出す(SYS-025)。ログインを終えた管理者でないときは、null を返す。
// その人のログインの状態で出すため、ファイルの保存の行ごとの決まり(home_carousel_photos_insert_admin)が、
// 管理者であることを、もう一度確かめる(SYS-018)。場所は、推測できない名前にする。
export async function createHomeCarouselPhotoUpload(
  deps: {
    createUserClient: (accessToken: string) => Pick<Db, "storage">;
    getSignedInAccount: HomeCarouselDeps["getSignedInAccount"];
  },
  accessToken: string,
): Promise<PhotoUpload | null> {
  if ((await signedInAdmin(deps, accessToken)) === null) {
    return null;
  }
  const path = `${randomUUID()}.jpg`;
  const { data, error } = await deps
    .createUserClient(accessToken)
    .storage.from(HOME_CAROUSEL_PHOTO_BUCKET)
    .createSignedUploadUrl(path);
  if (error) {
    throw error;
  }
  return { path, uploadUrl: data.signedUrl };
}

export function homeCarouselPhotoUrl(
  supabaseUrl: string,
  path: string,
): string {
  return publicPhotoUrl(supabaseUrl, HOME_CAROUSEL_PHOTO_BUCKET, path);
}

// カルーセルに、画像を登録する。順は、いちばん後ろになる。
export async function createHomeCarouselSlide(
  deps: WriteDeps,
  accessToken: string,
  input: HomeCarouselInput,
): Promise<CreateHomeCarouselSlideResult> {
  const admin = await signedInAdmin(deps, accessToken);
  if (admin === null) {
    return { status: "not_signed_in" };
  }
  const slide = normalizeHomeCarouselInput(input, deps.siteUrl);
  if (!slide.ok) {
    return { status: "invalid", fields: slide.fields };
  }
  const { data, error } = await deps.db.rpc(
    "admin_create_home_carousel_slide",
    {
      ...admin,
      p_photo_path: slide.photoPath,
      p_heading: slide.heading,
      p_note: slide.note,
      p_link_path: slide.linkPath,
    },
  );
  if (error) {
    throw error;
  }
  const status = readStatus("カルーセルの画像を登録する操作", data.status, [
    "saved",
    "invalid",
    "photo_missing",
    "limit_reached",
  ]);
  if (status === "saved") {
    if (data.slide_id === null) {
      throw new Error("登録した画像の id が返りませんでした");
    }
    return { status, slideId: data.slide_id };
  }
  return status === "invalid" ? { status, fields: [] } : { status };
}

// カルーセルの画像の、画像、見出し、一言、移る先を変える。
export async function updateHomeCarouselSlide(
  deps: WriteDeps,
  accessToken: string,
  slideId: string,
  input: HomeCarouselInput,
): Promise<UpdateHomeCarouselSlideResult> {
  const admin = await signedInAdmin(deps, accessToken);
  if (admin === null) {
    return { status: "not_signed_in" };
  }
  const slide = normalizeHomeCarouselInput(input, deps.siteUrl);
  if (!slide.ok) {
    return { status: "invalid", fields: slide.fields };
  }
  if (!UUID_PATTERN.test(slideId)) {
    return { status: "not_found" };
  }
  const { data, error } = await deps.db.rpc(
    "admin_update_home_carousel_slide",
    {
      ...admin,
      p_slide_id: slideId,
      p_photo_path: slide.photoPath,
      p_heading: slide.heading,
      p_note: slide.note,
      p_link_path: slide.linkPath,
    },
  );
  if (error) {
    throw error;
  }
  const status = readStatus("カルーセルの画像を変更する操作", data, [
    "saved",
    "invalid",
    "photo_missing",
    "not_found",
  ]);
  return status === "invalid" ? { status, fields: [] } : { status };
}

// カルーセルから、画像を削除する。ファイルは、1日1回の処理が消す(OPS-043)。
export async function deleteHomeCarouselSlide(
  deps: WriteDeps,
  accessToken: string,
  slideId: string,
): Promise<DeleteHomeCarouselSlideResult> {
  const admin = await signedInAdmin(deps, accessToken);
  if (admin === null) {
    return { status: "not_signed_in" };
  }
  if (!UUID_PATTERN.test(slideId)) {
    return { status: "not_found" };
  }
  const { data, error } = await deps.db.rpc(
    "admin_delete_home_carousel_slide",
    { ...admin, p_slide_id: slideId },
  );
  if (error) {
    throw error;
  }
  return {
    status: readStatus("カルーセルの画像を削除する操作", data, [
      "deleted",
      "not_found",
    ]),
  };
}

// 画像を、並びの position 番目(1 から数える)に動かす。
export async function moveHomeCarouselSlide(
  deps: WriteDeps,
  accessToken: string,
  slideId: string,
  position: number,
): Promise<MoveHomeCarouselSlideResult> {
  const admin = await signedInAdmin(deps, accessToken);
  if (admin === null) {
    return { status: "not_signed_in" };
  }
  if (!UUID_PATTERN.test(slideId)) {
    return { status: "not_found" };
  }
  if (!Number.isInteger(position) || position < 1) {
    return { status: "invalid" };
  }
  const { data, error } = await deps.db.rpc("admin_move_home_carousel_slide", {
    ...admin,
    p_slide_id: slideId,
    p_position: position,
  });
  if (error) {
    throw error;
  }
  return {
    status: readStatus("カルーセルの画像を並べ替える操作", data, [
      "moved",
      "unchanged",
      "invalid",
      "not_found",
    ]),
  };
}

// カルーセルの画像の1枚。管理者の画面と、トップページで使う。
export type HomeCarouselSlide = {
  slideId: string;
  photoPath: string;
  heading: string;
  note: string;
  linkPath: string;
};

// 管理者の画面の、カルーセルの画像の一覧を、並ぶ順に返す。その人のセッションで表を読む(AUTH-040)。
// 表の行ごとの決まりが、管理者だけを通す。ログインを終えた管理者でないときは、空の一覧になる。
export async function listHomeCarouselSlides(
  deps: Pick<HomeCarouselDeps, "createUserClient">,
  accessToken: string,
): Promise<HomeCarouselSlide[]> {
  const { data, error } = await deps
    .createUserClient(accessToken)
    .from("home_carousel_slides")
    .select("id, photo_path, heading, note, link_path")
    .order("sort_order");
  if (error) {
    throw error;
  }
  return data.map((row) => ({
    slideId: row.id,
    photoPath: row.photo_path,
    heading: row.heading,
    note: row.note,
    linkPath: row.link_path,
  }));
}

// 管理者の画面の、カルーセルの画像1枚を返す。記録にない画像と、ログインを終えた管理者でないときは、null を返す。
export async function getHomeCarouselSlide(
  deps: Pick<HomeCarouselDeps, "createUserClient">,
  accessToken: string,
  slideId: string,
): Promise<HomeCarouselSlide | null> {
  if (!UUID_PATTERN.test(slideId)) {
    return null;
  }
  // データベースは、id を小文字で返す。大文字で書かれた id でも、同じ画像を見つける。
  const id = slideId.toLowerCase();
  return (
    (await listHomeCarouselSlides(deps, accessToken)).find(
      (slide) => slide.slideId === id,
    ) ?? null
  );
}

// トップページ(SCR-061)に出すカルーセルの画像を、管理者が決めた順に返す。ログインしていない人の立場で読む(AUTH-040)。
export async function listPublicHomeCarouselSlides(
  deps: Pick<HomeCarouselDeps, "createPublicClient">,
): Promise<HomeCarouselSlide[]> {
  const { data, error } = await deps
    .createPublicClient()
    .rpc("admin_list_home_carousel_slides_public");
  if (error) {
    throw error;
  }
  return data.map((row) => ({
    slideId: row.slide_id,
    photoPath: row.photo_path,
    heading: row.heading,
    note: row.note,
    linkPath: row.link_path,
  }));
}

// どの画像にも使われておらず、置いてから1日を過ぎたファイルを消す(OPS-043)。
export function deleteUnusedHomeCarouselPhotos(deps: {
  db: Pick<Db, "rpc" | "storage">;
}): Promise<{ deleted: number; failed: number }> {
  return deleteUnusedPhotos(
    {
      storage: deps.db.storage,
      listUnused: async (limit) => {
        const { data, error } = await deps.db.rpc(
          "admin_list_unused_home_carousel_photos",
          { p_limit: limit },
        );
        if (error) {
          throw error;
        }
        return data;
      },
    },
    HOME_CAROUSEL_PHOTO_BUCKET,
  );
}
