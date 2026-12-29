import Link from "next/link";

import { TEXT_LINK_CLASS, TextLink } from "@/components/text-link";
import type { PageHideRecord } from "@/modules/producer";

import { HideRecordList, type OpenHide, OpenHideList } from "../../shown-hide";
import {
  PAGE_HIDE_MESSAGES,
  pageAddHidePath,
  pageHidePath,
  pagePreviewPath,
  pageUnhidePath,
  pageUnresolvedPath,
} from "../state";

// 森びとのページの公開停止(FR-300、FR-304)と、その記録(FR-307、SCR-007)。
// 公開停止は、問題1件ごとの記録で、1つのページが、同時に複数持てる(Issue #492)。解除していない公開停止を、1件ずつ、
// 日時と理由とともに示し、1件ごとに、解除の手続きへの入口を置く。公開停止のページには、別の理由の公開停止を追加できる。
// 公開停止にする操作、追加する操作、解除する操作は、オーナーとスタッフの両方が使える。理由を入れるページを経てから変える。
// 役割が外れた森びとでは、公開停止にする入口と、追加する入口を示さない(ページを開けないため)。公開停止のまま役割が外れた森びとでも、解除する入口は示す(FR-305)。
// ページの内容は、お客さんと同じ表示で確かめられる(公開停止の間は、お客さんのページに内容が出ないため)。
// ページ(page.tsx)が読んだ値を受け取って示すだけにする(作業環境で、データベースなしに画面を確かめるため)。
export function PageVisibilitySection({
  producerId,
  removed,
  hides,
  records,
}: {
  producerId: string;
  // 生産者の役割が外れているか。
  removed: boolean;
  // 解除していない公開停止(公開停止にした順)。公開停止にしていないときは、空である。
  hides: OpenHide[];
  records: PageHideRecord[];
}) {
  return (
    <section aria-labelledby="page-visibility-heading" className="mt-10">
      <h2 id="page-visibility-heading" className="font-heading text-heading">
        森びとのページの公開停止
      </h2>
      <p className="mt-4">
        公開停止にする基準は、
        <TextLink href="/producer-terms">利用規約(販売者向け)</TextLink>
        のとおりです。公開停止の間、お客さんには「準備中」と表示されます。商品と注文は、変わりません。
      </p>
      <p className="mt-4">
        今の状態:{" "}
        {hides.length > 0
          ? `公開停止(解除していないものが${hides.length.toLocaleString("ja-JP")}件)`
          : "公開停止にしていない"}
      </p>
      <p className="mt-4">
        <Link href={pagePreviewPath(producerId)} className={TEXT_LINK_CLASS}>
          ページの内容を確かめる
        </Link>
      </p>
      {hides.length > 0 ? (
        <>
          <OpenHideList
            hides={hides}
            afterAll={
              removed
                ? "すべて解除しても、森びとの役割が外れているため、ページは開けません。"
                : "すべて解除すると、ページは、公開停止にする前の状態に戻ります。"
            }
            unhidePath={(recordId) => pageUnhidePath(producerId, recordId)}
            unresolvedPath={(recordId) =>
              pageUnresolvedPath(producerId, recordId)
            }
          />
          {removed ? null : (
            <p className="mt-6">
              別の問題が見つかったとき:{" "}
              <Link
                href={pageAddHidePath(producerId)}
                className={TEXT_LINK_CLASS}
              >
                公開停止を追加する手続きに進む
              </Link>
            </p>
          )}
        </>
      ) : removed ? (
        <p className="mt-4 text-note text-text-muted">
          {PAGE_HIDE_MESSAGES.removed}
        </p>
      ) : (
        <p className="mt-4">
          <Link href={pageHidePath(producerId)} className={TEXT_LINK_CLASS}>
            公開停止にする手続きに進む
          </Link>
        </p>
      )}

      <HideRecordList records={records} />
    </section>
  );
}
