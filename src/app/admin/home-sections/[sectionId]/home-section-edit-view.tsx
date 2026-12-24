import Image from "next/image";

import { buttonClass } from "@/components/button";
import { INPUT_CLASS } from "@/components/field";
import { FormSection } from "@/components/form-section";
import { Notice } from "@/components/notice";
import { SortableList } from "@/components/sortable-list";
import { BackLink } from "@/components/text-link";
import type { AdminHomeSection } from "@/modules/admin";

import { moveItemAction, removeItemAction } from "../actions";
import { SectionForm } from "../section-form";
import {
  ADD_ITEMS_ID,
  HOME_SECTION_KIND_LABELS,
  HOME_SECTIONS_PATH,
  homeSectionEditPath,
} from "../state";
import { AddItemButton } from "./add-item-button";
import { DeleteSection } from "./delete-section";

// セクションの編集の中身。ページ(page.tsx)が読んだ値を受け取って示すだけにする(作業環境で、ログインなしに画面を確かめるため)。
// 上から、見出しと一言、並べたもの(並べ替えと、外す操作)、追加(名前で検索して選ぶ)、削除の順に置く。

// 並べたもの。photoUrl は、画像がないときは null。listed は、今、トップページに出ているか。
export type EditItem = {
  itemId: string;
  name: string;
  photoUrl: string | null;
  listed: boolean;
};

// 追加の候補(検索の結果)。added は、すでにこのセクションに入っているか。detail は、名前の下に小さく示す文。
export type Candidate = {
  targetId: string;
  name: string;
  detail: string;
  photoUrl: string;
  added: boolean;
};

export type CandidateSearch =
  // 検索の言葉がないとき。新しいもの(商品)か、一覧の順(森びと)で、候補を示す。
  | { kind: "default"; candidates: Candidate[]; total: number }
  | { kind: "found"; keyword: string; candidates: Candidate[]; total: number }
  // 検索の言葉が、長すぎるか、多すぎる。
  | { kind: "invalid"; keyword: string };

export function HomeSectionEditView({
  section,
  items,
  search,
  maxItems,
  headingMax,
  noteMax,
  message,
}: {
  section: AdminHomeSection;
  items: EditItem[];
  search: CandidateSearch;
  maxItems: number;
  headingMax: number;
  noteMax: number;
  // ほかのページから移ってきたときに示す文。
  message: string | null;
}) {
  const kindLabel = HOME_SECTION_KIND_LABELS[section.kind];
  const full = items.length >= maxItems;
  const unlisted = items.filter((item) => !item.listed).length;
  return (
    <>
      {message ? (
        <Notice kind="info" className="mt-6">
          {message}
        </Notice>
      ) : null}
      <div className="mt-6 flex flex-col gap-8">
        <FormSection id="section-text" title="見出しと一言">
          <p>
            並べるもの: <strong>{kindLabel}</strong>(変えられません)
          </p>
          <SectionForm
            section={section}
            headingMax={headingMax}
            noteMax={noteMax}
          />
        </FormSection>

        <FormSection
          id="section-items"
          title={`並べる${kindLabel}`}
          description={`${items.length}件(${maxItems}件まで)。上から順に、トップページでは左から並びます。トップページには8件まで出て、それより多いときは「もっと見る」で、すべてを見られます。`}
        >
          {unlisted > 0 ? (
            <Notice kind="info" role="note">
              {unlisted}
              件は、公開されていないため、トップページに出ていません。公開されると、出るようになります。
            </Notice>
          ) : null}
          {items.length === 0 ? (
            <p>
              まだ何も並べていません。下の「{kindLabel}
              を追加する」から追加してください。何も並べていないセクションは、トップページに出ません。
            </p>
          ) : (
            <div>
              <SortableList
                label={`並べる${kindLabel}`}
                action={moveItemAction}
                items={items.map((item) => ({
                  id: item.itemId,
                  name: item.name,
                  content: <ItemRow item={item} />,
                }))}
              />
            </div>
          )}
        </FormSection>

        <FormSection
          id={ADD_ITEMS_ID}
          title={`${kindLabel}を追加する`}
          description={
            section.kind === "product"
              ? "追加できるのは、商品の一覧に出ている商品です。"
              : "追加できるのは、ページを公開している森びとです。トップページには、森びとのカバー画像(売っているものやサービスの画像)が出ます。"
          }
        >
          {full ? (
            <p className="rounded-card bg-brand-surface p-4">
              {maxItems}
              件まで並べられます。追加するには、並べたものを外してください。
            </p>
          ) : (
            <>
              {/* 検索は、状態を変えないため、GET で送る。送ったあとに、この節に戻るよう、行き先に節の id を付ける */}
              <form
                action={`${homeSectionEditPath(section.sectionId)}#${ADD_ITEMS_ID}`}
                method="get"
                role="search"
                className="flex items-end gap-2"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <label
                    htmlFor="candidate-keyword"
                    className="text-card font-bold"
                  >
                    名前で検索する
                  </label>
                  <input
                    id="candidate-keyword"
                    type="search"
                    name="q"
                    defaultValue={
                      search.kind === "default" ? "" : search.keyword
                    }
                    className={INPUT_CLASS}
                  />
                </div>
                <button
                  type="submit"
                  className={buttonClass({ variant: "outline" })}
                >
                  検索
                </button>
              </form>
              <CandidateList
                sectionId={section.sectionId}
                kindLabel={kindLabel}
                search={search}
              />
            </>
          )}
        </FormSection>

        <FormSection id="section-delete" title="セクションの削除">
          <DeleteSection
            sectionId={section.sectionId}
            heading={section.heading}
          />
        </FormSection>
      </div>
      <p className="mt-6">
        <BackLink href={HOME_SECTIONS_PATH}>セクションの一覧に戻る</BackLink>
      </p>
    </>
  );
}

function Photo({ url }: { url: string | null }) {
  return (
    <div className="relative size-14 shrink-0 overflow-hidden rounded-input bg-photo">
      {/* 名前がすぐ横にあるため、写真は飾りとして扱い、読み上げない */}
      {url ? (
        <Image src={url} alt="" fill sizes="56px" className="object-cover" />
      ) : null}
    </div>
  );
}

function ItemRow({ item }: { item: EditItem }) {
  return (
    <div className="flex items-center gap-3 py-1">
      <Photo url={item.photoUrl} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-body font-bold break-words">
          {item.name === "" ? "(名前がありません)" : item.name}
        </p>
        {item.listed ? null : (
          <p className="text-note font-bold">
            公開されていないため、トップページに出ていません。
          </p>
        )}
      </div>
      <form action={removeItemAction} className="shrink-0">
        <input type="hidden" name="itemId" value={item.itemId} />
        <button
          type="submit"
          aria-label={`「${item.name}」を外す`}
          className={buttonClass({ variant: "text" })}
        >
          外す
        </button>
      </form>
    </div>
  );
}

function CandidateList({
  sectionId,
  kindLabel,
  search,
}: {
  sectionId: string;
  kindLabel: string;
  search: CandidateSearch;
}) {
  if (search.kind === "invalid") {
    return (
      <p role="status">
        検索の言葉が長すぎるか、多すぎます。短くして、もう一度検索してください。
      </p>
    );
  }
  if (search.candidates.length === 0) {
    return (
      <p role="status">
        {search.kind === "found"
          ? `「${search.keyword}」に合う${kindLabel}は、見つかりませんでした。`
          : `追加できる${kindLabel}は、まだありません。`}
      </p>
    );
  }
  const more = search.total - search.candidates.length;
  return (
    <div>
      <p role="status" className="text-note text-text-muted">
        {search.kind === "found"
          ? `「${search.keyword}」に合う${kindLabel}: ${search.total}件`
          : `${kindLabel}: ${search.total}件`}
        {more > 0
          ? `(${search.candidates.length}件を表示しています。見つからないときは、名前で検索してください)`
          : ""}
      </p>
      <ul aria-label="追加の候補" className="mt-2 border-t border-border">
        {search.candidates.map((candidate) => (
          <li
            key={candidate.targetId}
            className="flex items-center gap-3 border-b border-border py-2"
          >
            <Photo url={candidate.photoUrl} />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <p className="text-body font-bold break-words">
                {candidate.name}
              </p>
              <p className="text-note break-words text-text-muted">
                {candidate.detail}
              </p>
            </div>
            <div className="shrink-0">
              {candidate.added ? (
                <span className="text-note font-bold text-text-muted">
                  追加済み
                </span>
              ) : (
                <AddItemButton
                  sectionId={sectionId}
                  targetId={candidate.targetId}
                  name={candidate.name}
                />
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
