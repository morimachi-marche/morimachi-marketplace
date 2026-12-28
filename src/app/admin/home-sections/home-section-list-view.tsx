import Link from "next/link";

import { buttonClass } from "@/components/button";
import { Notice } from "@/components/notice";
import { SortableList } from "@/components/sortable-list";
import { BackLink } from "@/components/text-link";
import type { AdminHomeSection } from "@/modules/admin";

import { ADMIN_HOME_SETTINGS_PATH } from "../admin-paths";
import { moveSectionAction } from "./actions";
import {
  HOME_SECTION_KIND_LABELS,
  HOME_SECTION_NEW_PATH,
  homeSectionEditPath,
} from "./state";

// セクションの一覧の中身。ページ(page.tsx)が読んだ値を受け取って示すだけにする(作業環境で、ログインなしに画面を確かめるため)。
// セクションを、トップページに並ぶ順に並べる。行を押すと、編集の画面を開く。順は、つまみを押したまま動かして変える。
// 削除は、押し間違いを防ぐため、編集の画面に置く。
export function HomeSectionListView({
  sections,
  maxCount,
  message,
}: {
  sections: AdminHomeSection[];
  maxCount: number;
  // ほかのページから移ってきたときに示す文。
  message: string | null;
}) {
  const full = sections.length >= maxCount;
  return (
    <>
      <p className="mt-6">
        トップページに、見出しを付けて、商品や森びとを並べます。
      </p>
      {message ? (
        <Notice kind="info" className="mt-6">
          {message}
        </Notice>
      ) : null}

      <div className="mt-6">
        {full ? (
          <p className="rounded-card bg-brand-surface p-4">
            セクションは{maxCount}
            個まで登録できます。新しいセクションを追加するには、今あるセクションを削除してください。
          </p>
        ) : (
          <Link
            href={HOME_SECTION_NEW_PATH}
            className={buttonClass({ fullWidth: true })}
          >
            セクションを追加する
          </Link>
        )}
      </div>

      {sections.length === 0 ? (
        <p className="mt-6">
          セクションは、まだありません。「セクションを追加する」から追加してください。
        </p>
      ) : (
        <div className="mt-6">
          <p className="mb-2 text-note text-text-muted">
            {sections.length}個({maxCount}
            個まで)。上から順に、トップページに並びます。
          </p>
          <SortableList
            label="セクション"
            action={moveSectionAction}
            items={sections.map((section) => ({
              id: section.sectionId,
              name: section.heading,
              content: <SectionRow section={section} />,
            }))}
          />
        </div>
      )}
      <p className="mt-6">
        <BackLink href={ADMIN_HOME_SETTINGS_PATH}>
          トップページの設定に戻る
        </BackLink>
      </p>
    </>
  );
}

function SectionRow({ section }: { section: AdminHomeSection }) {
  return (
    <Link
      href={homeSectionEditPath(section.sectionId)}
      className="flex min-h-11 flex-col justify-center gap-0.5 py-1 text-text no-underline"
    >
      <span className="text-body font-bold break-words">{section.heading}</span>
      <span className="text-note text-text-muted">
        {HOME_SECTION_KIND_LABELS[section.kind]}・{section.itemCount}件
      </span>
      <ListedNote section={section} />
    </Link>
  );
}

// トップページに出ていないものがあるときの注意。色だけで伝えないよう、文で書く。
function ListedNote({ section }: { section: AdminHomeSection }) {
  const unlisted = section.itemCount - section.listedCount;
  const text =
    section.itemCount === 0
      ? "まだ何も並べていないため、トップページに出ていません。"
      : section.listedCount === 0
        ? "並べたものがすべて公開されていないため、トップページに出ていません。"
        : unlisted > 0
          ? `${unlisted}件は、公開されていないため、トップページに出ていません。`
          : null;
  return text ? <span className="text-note font-bold">{text}</span> : null;
}
