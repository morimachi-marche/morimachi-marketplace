import "server-only";

import { requireEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createPublicClient } from "@/lib/supabase/public";
import { createUserClient } from "@/lib/supabase/user";
import { getSignedInAccount } from "@/modules/account";
import { toPublicProductSummary } from "@/modules/product";

import * as homeCarousel from "./home-carousel";
import * as homeSections from "./home-sections";
import * as recipients from "./recipients";

// 管理者の機能(基本設計書の SYS-041)。管理者(ENT-025)、トップページのセクション(Issue #436)、
// トップページのカルーセル(Issue #448)のデータを持つ。

export type { AdminRecipient } from "./recipients";
export type {
  CreateHomeCarouselSlideResult,
  DeleteHomeCarouselSlideResult,
  HomeCarouselField,
  HomeCarouselInput,
  HomeCarouselSlide,
  MoveHomeCarouselSlideResult,
  UpdateHomeCarouselSlideResult,
} from "./home-carousel";
export {
  HOME_CAROUSEL_HEADING_MAX_LENGTH,
  HOME_CAROUSEL_NOTE_MAX_LENGTH,
  HOME_CAROUSEL_SLIDES_MAX,
} from "./home-carousel";
export type {
  AddHomeSectionItemResult,
  AdminHomeSection,
  AdminHomeSectionItem,
  CreateHomeSectionResult,
  DeleteHomeSectionResult,
  HomeSectionKind,
  HomeSectionProducer,
  HomeSectionTextField,
  MoveHomeSectionResult,
  PublicHomeSection,
  RemoveHomeSectionItemResult,
  UpdateHomeSectionResult,
} from "./home-sections";
export {
  HOME_SECTION_HEADING_MAX_LENGTH,
  HOME_SECTION_ITEMS_MAX,
  HOME_SECTION_NOTE_MAX_LENGTH,
  HOME_SECTION_PREVIEW_COUNT,
  HOME_SECTIONS_MAX,
} from "./home-sections";

// 管理者への知らせの宛先(IF-057)。「知らせ」が、送るときに呼ぶ。
export function getAdminRecipient(adminId: string) {
  return recipients.getAdminRecipient({ db: createAdminClient() }, adminId);
}

// トップページのセクションの書き込み。ログインを終えた管理者(オーナーとスタッフ)だけが使える。
// 入口(Server Action)は、リクエストごとの検証(AUTH-030)のあとに呼ぶ。
function homeSectionWriteDeps() {
  return { db: createAdminClient(), getSignedInAccount };
}

// セクションを作る(SCR-061 に出す、見出しを付けた商品か森びとの並び)。
export function createHomeSection(
  accessToken: string,
  input: { kind: string; heading: string; note: string },
): Promise<homeSections.CreateHomeSectionResult> {
  return homeSections.createHomeSection(
    homeSectionWriteDeps(),
    accessToken,
    input,
  );
}

// セクションの見出しと一言を変える。
export function updateHomeSection(
  accessToken: string,
  sectionId: string,
  input: { heading: string; note: string },
): Promise<homeSections.UpdateHomeSectionResult> {
  return homeSections.updateHomeSection(
    homeSectionWriteDeps(),
    accessToken,
    sectionId,
    input,
  );
}

// セクションを削除する。
export function deleteHomeSection(
  accessToken: string,
  sectionId: string,
): Promise<homeSections.DeleteHomeSectionResult> {
  return homeSections.deleteHomeSection(
    homeSectionWriteDeps(),
    accessToken,
    sectionId,
  );
}

// セクションを、並びの position 番目(1 から数える)に動かす。
export function moveHomeSection(
  accessToken: string,
  sectionId: string,
  position: number,
): Promise<homeSections.MoveHomeSectionResult> {
  return homeSections.moveHomeSection(
    homeSectionWriteDeps(),
    accessToken,
    sectionId,
    position,
  );
}

// セクションに、商品か森びとを足す。足せるのは、今、一覧に出ているものだけである。
export function addHomeSectionItem(
  accessToken: string,
  sectionId: string,
  targetId: string,
): Promise<homeSections.AddHomeSectionItemResult> {
  return homeSections.addHomeSectionItem(
    homeSectionWriteDeps(),
    accessToken,
    sectionId,
    targetId,
  );
}

// セクションから、並べたものを外す。
export function removeHomeSectionItem(
  accessToken: string,
  itemId: string,
): Promise<homeSections.RemoveHomeSectionItemResult> {
  return homeSections.removeHomeSectionItem(
    homeSectionWriteDeps(),
    accessToken,
    itemId,
  );
}

// 並べたものを、そのセクションの中で、position 番目(1 から数える)に動かす。
export function moveHomeSectionItem(
  accessToken: string,
  itemId: string,
  position: number,
): Promise<homeSections.MoveHomeSectionResult> {
  return homeSections.moveHomeSectionItem(
    homeSectionWriteDeps(),
    accessToken,
    itemId,
    position,
  );
}

// 管理者の画面のセクションの一覧。その人のセッションで読む(AUTH-040)。
export function listHomeSections(
  accessToken: string,
): Promise<homeSections.AdminHomeSection[]> {
  return homeSections.listHomeSections({ createUserClient }, accessToken);
}

// 管理者の画面の、セクション1つと、並べたもの。その人のセッションで読む(AUTH-040)。
export function getHomeSection(accessToken: string, sectionId: string) {
  return homeSections.getHomeSection(
    { createUserClient },
    accessToken,
    sectionId,
  );
}

// トップページとセクションのページの読み取り。ログインしていない人の立場で読む(AUTH-040)。
function homeSectionPublicDeps() {
  return {
    createPublicClient,
    toProductSummary: toPublicProductSummary,
  };
}

// トップページ(SCR-061)に出すセクション。
export function listPublicHomeSections(): Promise<
  homeSections.PublicHomeSection[]
> {
  return homeSections.listPublicHomeSections(homeSectionPublicDeps());
}

// セクションのすべてを並べるページに出す、セクション1つ。出せないときは null。
export function getPublicHomeSection(
  sectionId: string,
): Promise<homeSections.PublicHomeSection | null> {
  return homeSections.getPublicHomeSection(homeSectionPublicDeps(), sectionId);
}

// トップページのカルーセルの書き込み。ログインを終えた管理者(オーナーとスタッフ)だけが使える。
// 入口(Server Action)は、リクエストごとの検証(AUTH-030)のあとに呼ぶ。
function homeCarouselWriteDeps() {
  return {
    db: createAdminClient(),
    getSignedInAccount,
    siteUrl: requireEnv("SITE_URL"),
  };
}

// カルーセルの画像を1枚送るための URL を出す。ログインを終えた管理者でないときは、null を返す。
export function createHomeCarouselPhotoUpload(accessToken: string) {
  return homeCarousel.createHomeCarouselPhotoUpload(
    { createUserClient, getSignedInAccount },
    accessToken,
  );
}

// カルーセルの画像を見る URL。
export function homeCarouselPhotoUrl(path: string): string {
  return homeCarousel.homeCarouselPhotoUrl(requireEnv("SUPABASE_URL"), path);
}

// カルーセルに、画像を登録する(SCR-061 のいちばん上に出す)。
export function createHomeCarouselSlide(
  accessToken: string,
  input: homeCarousel.HomeCarouselInput,
): Promise<homeCarousel.CreateHomeCarouselSlideResult> {
  return homeCarousel.createHomeCarouselSlide(
    homeCarouselWriteDeps(),
    accessToken,
    input,
  );
}

// カルーセルの画像の、画像、見出し、一言、移る先を変える。
export function updateHomeCarouselSlide(
  accessToken: string,
  slideId: string,
  input: homeCarousel.HomeCarouselInput,
): Promise<homeCarousel.UpdateHomeCarouselSlideResult> {
  return homeCarousel.updateHomeCarouselSlide(
    homeCarouselWriteDeps(),
    accessToken,
    slideId,
    input,
  );
}

// カルーセルから、画像を削除する。
export function deleteHomeCarouselSlide(
  accessToken: string,
  slideId: string,
): Promise<homeCarousel.DeleteHomeCarouselSlideResult> {
  return homeCarousel.deleteHomeCarouselSlide(
    homeCarouselWriteDeps(),
    accessToken,
    slideId,
  );
}

// 画像を、並びの position 番目(1 から数える)に動かす。
export function moveHomeCarouselSlide(
  accessToken: string,
  slideId: string,
  position: number,
): Promise<homeCarousel.MoveHomeCarouselSlideResult> {
  return homeCarousel.moveHomeCarouselSlide(
    homeCarouselWriteDeps(),
    accessToken,
    slideId,
    position,
  );
}

// 管理者の画面の、カルーセルの画像の一覧。その人のセッションで読む(AUTH-040)。
export function listHomeCarouselSlides(
  accessToken: string,
): Promise<homeCarousel.HomeCarouselSlide[]> {
  return homeCarousel.listHomeCarouselSlides({ createUserClient }, accessToken);
}

// 管理者の画面の、カルーセルの画像1枚。その人のセッションで読む(AUTH-040)。
export function getHomeCarouselSlide(
  accessToken: string,
  slideId: string,
): Promise<homeCarousel.HomeCarouselSlide | null> {
  return homeCarousel.getHomeCarouselSlide(
    { createUserClient },
    accessToken,
    slideId,
  );
}

// トップページ(SCR-061)に出すカルーセルの画像。ログインしていない人の立場で読む(AUTH-040)。
export function listPublicHomeCarouselSlides(): Promise<
  homeCarousel.HomeCarouselSlide[]
> {
  return homeCarousel.listPublicHomeCarouselSlides({ createPublicClient });
}

// どの画像にも使われていないカルーセルのファイルを消す(OPS-043)。1日1回の処理が呼ぶ。
export function deleteUnusedHomeCarouselPhotos(): Promise<{
  deleted: number;
  failed: number;
}> {
  return homeCarousel.deleteUnusedHomeCarouselPhotos({
    db: createAdminClient(),
  });
}
