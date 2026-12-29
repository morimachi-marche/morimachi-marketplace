import Link from "next/link";

import { TEXT_LINK_CLASS } from "@/components/text-link";

import { formatAdminDateTime } from "./products/admin-product-list-view";

// 商品の公開停止(SCR-049)と、森びとのページの公開停止(SCR-048)で、同じ形で使う表示。
// 公開停止は、問題1件ごとの記録で、1つの商品(1つのページ)が、同時に複数持てる(Issue #492)。
// 1件ずつ、公開停止にした日時と理由で見分ける。番号は付けない(解除すると、番号がずれるため)。

// 解除されていない公開停止の1件。recordId は、「公開停止にした」記録の id で、解除するときに渡す。
// fixReportedAt は、森びとが修正を報告し、管理者がまだ答えていないときの、報告した日時(Issue #478)。
// unresolvedNote は、管理者が、修正が済んでいないことを最後に伝えたときの、内容と日時。どちらも、ないときは null。
export type OpenHide = {
  recordId: string;
  reason: string;
  hiddenAt: string;
  fixReportedAt: string | null;
  unresolvedNote: { body: string; sentAt: string } | null;
};

// 公開停止の記録の1件(公開停止にした、解除した)。hiddenRecordId は、解除の記録が指す、解除した「公開停止にした」記録の id。
export type HideRecordItem = {
  recordId: string;
  hiddenRecordId: string | null;
  changedAt: string;
  action: "hidden" | "unhidden";
  reason: string;
  changedByEmail: string | null;
};

// 公開停止の1件(いつ、どの理由で公開停止にしたか)。管理者が、どの公開停止を解除するのかを確かめてから、解除できるようにする(FR-203)。
export function ShownHide({
  hide,
}: {
  hide: { reason: string; hiddenAt: string };
}) {
  return (
    <dl className="space-y-2">
      <div>
        <dt className="text-note text-text-muted">公開停止にした日時</dt>
        <dd>{formatAdminDateTime(hide.hiddenAt)}</dd>
      </div>
      <div>
        <dt className="text-note text-text-muted">理由</dt>
        <dd className="break-words whitespace-pre-wrap">{hide.reason}</dd>
      </div>
    </dl>
  );
}

// 森びとの修正の報告と、管理者が修正が済んでいないと伝えた内容(Issue #478)。公開停止の1件ごとに示す。
// 報告がある公開停止には、札を出す(一覧の中で、確認が要るものを、すぐ見分けられるように)。
export function HideFixStatus({
  hide,
}: {
  hide: Pick<OpenHide, "fixReportedAt" | "unresolvedNote">;
}) {
  if (!hide.fixReportedAt && !hide.unresolvedNote) {
    return null;
  }
  return (
    <div className="mt-3 space-y-3 border-t border-border pt-3">
      {hide.unresolvedNote ? (
        <div>
          <p className="text-note text-text-muted">
            修正が済んでいないことを伝えた日時
          </p>
          <p>{formatAdminDateTime(hide.unresolvedNote.sentAt)}</p>
          <p className="mt-1 break-words whitespace-pre-wrap">
            {hide.unresolvedNote.body}
          </p>
        </div>
      ) : null}
      {hide.fixReportedAt ? (
        <div>
          <p>
            <span className="inline-flex items-center rounded-full border border-warning bg-warning-surface px-3 py-0.5 text-note leading-normal font-bold text-warning">
              修正の報告があります
            </span>
          </p>
          <p className="mt-1 text-card text-text-muted">
            報告した日時: {formatAdminDateTime(hide.fixReportedAt)}
          </p>
        </div>
      ) : null}
    </div>
  );
}

// 解除されていない公開停止の一覧と、1件ごとの、解除の手続きへの入口。
// 入口の言葉(解除の手続きに進む)は、理由を入れるページのボタン(この公開停止を解除する)と分ける。
// 入口を押しただけでは、解除されないことが分かるようにするためである。
// 修正の報告がある公開停止には、修正が済んでいないことを伝える手続きへの入口も置く(Issue #478)。
export function OpenHideList({
  hides,
  afterAll,
  unhidePath,
  unresolvedPath,
}: {
  hides: OpenHide[];
  // すべて解除したときに起きること(1文)。
  afterAll: string;
  unhidePath: (recordId: string) => string;
  unresolvedPath: (recordId: string) => string;
}) {
  return (
    <>
      <h3 className="mt-8 font-heading text-price">
        解除していない公開停止({hides.length.toLocaleString("ja-JP")}件)
      </h3>
      <p className="mt-2">1件ずつ解除します。{afterAll}</p>
      <ul aria-label="解除していない公開停止" className="mt-3 space-y-3">
        {hides.map((hide) => (
          <li
            key={hide.recordId}
            className="rounded-card border border-border p-3"
          >
            <ShownHide hide={hide} />
            <HideFixStatus hide={hide} />
            <p className="mt-3">
              <Link
                href={unhidePath(hide.recordId)}
                className={TEXT_LINK_CLASS}
              >
                解除の手続きに進む
              </Link>
            </p>
            {hide.fixReportedAt ? (
              <p className="mt-2">
                <Link
                  href={unresolvedPath(hide.recordId)}
                  className={TEXT_LINK_CLASS}
                >
                  修正が済んでいないことを伝える手続きに進む
                </Link>
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}

// これまでの公開停止の記録(FR-184、FR-307、SCR-007)。公開停止の1件ごとにまとめ、解除した記録を、その公開停止の下に示す。
// どの解除が、どの公開停止のものかが分かるようにするためである。新しい公開停止を上に並べる(records は、新しい順で受け取る)。
export function HideRecordList({ records }: { records: HideRecordItem[] }) {
  const unhiddenBy = new Map(
    records
      .filter((record) => record.hiddenRecordId !== null)
      .map((record) => [record.hiddenRecordId, record]),
  );
  const hidden = records.filter((record) => record.action === "hidden");
  return (
    <>
      <h3 className="mt-10 font-heading text-price">
        これまでの公開停止の記録
      </h3>
      {hidden.length === 0 ? (
        <p className="mt-2">公開停止にした記録はありません。</p>
      ) : (
        <ul aria-label="これまでの公開停止の記録" className="mt-2 space-y-3">
          {hidden.map((record) => {
            const unhidden = unhiddenBy.get(record.recordId);
            return (
              <li
                key={record.recordId}
                className="rounded-card border border-border p-3"
              >
                <p className="font-bold">
                  公開停止にした({unhidden ? "解除済み" : "解除していない"})
                </p>
                <RecordFacts record={record} />
                {unhidden ? (
                  <div className="mt-3 border-t border-border pt-3">
                    <p className="font-bold">この公開停止を解除した</p>
                    <RecordFacts record={unhidden} />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function RecordFacts({ record }: { record: HideRecordItem }) {
  return (
    <>
      <p className="mt-1 break-words whitespace-pre-wrap">
        理由: {record.reason}
      </p>
      <p className="mt-1 text-card">
        {formatAdminDateTime(record.changedAt)}
        <br />
        操作した管理者: {record.changedByEmail ?? "外した管理者"}
      </p>
    </>
  );
}
