import Link from "next/link";

import { TEXT_LINK_CLASS, TextLink } from "@/components/text-link";
import type { PageHideRecord } from "@/modules/producer";

import {
  PAGE_HIDE_MESSAGES,
  pageHidePath,
  pagePreviewPath,
  pageUnhidePath,
} from "../state";

const dateTimeFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  dateStyle: "medium",
  timeStyle: "short",
});

function formatDateTime(value: string): string {
  return dateTimeFormat.format(new Date(value));
}

// 森びとのページの公開停止(FR-300、FR-304)と、その記録(FR-307、SCR-007)。
// 公開停止にする操作と、解除する操作は、オーナーとスタッフの両方が使える。理由を入れるページを経てから変える。
// 役割が外れた森びとでは、公開停止にする入口を示さない(ページを開けないため)。公開停止のまま役割が外れた森びとでは、解除する入口を示す(FR-305)。
// ページの内容は、お客さんと同じ表示で確かめられる(公開停止の間は、お客さんのページに内容が出ないため)。
// ページ(page.tsx)が読んだ値を受け取って示すだけにする(作業環境で、データベースなしに画面を確かめるため)。
export function PageVisibilitySection({
  producerId,
  removed,
  hiddenAt,
  records,
}: {
  producerId: string;
  // 生産者の役割が外れているか。
  removed: boolean;
  // 管理者が公開停止にした日時。公開停止にしていないときは null。
  hiddenAt: string | null;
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
        {hiddenAt
          ? `公開停止(${formatDateTime(hiddenAt)}から)`
          : "公開停止にしていない"}
      </p>
      <p className="mt-4">
        <Link href={pagePreviewPath(producerId)} className={TEXT_LINK_CLASS}>
          ページの内容を確かめる
        </Link>
      </p>
      {hiddenAt ? (
        <p className="mt-4">
          <Link href={pageUnhidePath(producerId)} className={TEXT_LINK_CLASS}>
            公開停止を解除する
          </Link>
        </p>
      ) : removed ? (
        <p className="mt-4 text-note text-text-muted">
          {PAGE_HIDE_MESSAGES.removed}
        </p>
      ) : (
        <p className="mt-4">
          <Link href={pageHidePath(producerId)} className={TEXT_LINK_CLASS}>
            ページを公開停止にする
          </Link>
        </p>
      )}

      <h3 className="mt-8 font-heading text-price">
        公開停止にした記録と、解除した記録
      </h3>
      {records.length === 0 ? (
        <p className="mt-2">公開停止にした記録はありません。</p>
      ) : (
        <ul className="mt-2 space-y-3">
          {records.map((record) => (
            <li
              key={`${record.changedAt}-${record.action}`}
              className="rounded-card border border-border p-3"
            >
              <p className="font-bold">
                {record.action === "hidden"
                  ? "公開停止にした"
                  : "公開停止を解除した"}
              </p>
              <p className="mt-1 break-all whitespace-pre-wrap">
                理由: {record.reason}
              </p>
              <p className="mt-1 text-card">
                {formatDateTime(record.changedAt)}
                <br />
                操作した管理者: {record.changedByEmail ?? "外した管理者"}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
