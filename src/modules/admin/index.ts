import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { createPublicClient } from "@/lib/supabase/public";
import { createUserClient } from "@/lib/supabase/user";
import { getSignedInAccount } from "@/modules/account";
import { toPublicProducerSummary } from "@/modules/producer";
import { toPublicProductSummary } from "@/modules/product";

import * as homeSections from "./home-sections";
import * as recipients from "./recipients";

// 管理者の機能(基本設計書の SYS-041)。管理者(ENT-025)と、トップページのセクション(Issue #436)のデータを持つ。

export type { AdminRecipient } from "./recipients";
export type {
  AddHomeSectionItemResult,
  AdminHomeSection,
  AdminHomeSectionItem,
  CreateHomeSectionResult,
  DeleteHomeSectionResult,
  HomeSectionKind,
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
    toProducerSummary: toPublicProducerSummary,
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
