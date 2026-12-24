import { Notice } from "@/components/notice";
import { StatusBadge } from "@/components/status-badge";
import { ErrorFieldLinks } from "@/components/submit-result";
import { TextLink } from "@/components/text-link";
import type { PagePublishField, ProducerPageState } from "@/modules/producer";

import { missingFieldLinks } from "./state";

// 森びとのページが公開中か、準備中か、非公開かを示す(FR-294、FR-301)。準備中のときは、足りない項目を並べ、押すとその欄に移る。
// 自分のページへのリンクは、公開中のときだけ示す(準備中と非公開のページを開いても、準備中としか出ないため)。
// 非公開の理由は、この画面のいちばん上の帯(PageHiddenNotice)に示す。
export function PageStatus({
  state,
  missing,
  pagePath,
}: {
  state: ProducerPageState;
  missing: PagePublishField[];
  pagePath: string;
}) {
  if (state === "hidden") {
    return (
      <div className="flex flex-col gap-2 rounded-card bg-brand-surface p-4">
        <p>
          <StatusBadge kind="stopped">非公開</StatusBadge>
        </p>
        <p>
          森町マルシェが非公開にしているため、お客さんには見えていません。理由は、この画面のいちばん上にあります。内容は、このまま編集できます。
        </p>
        {missing.length > 0 ? (
          <>
            <p>
              次の項目も、まだ入っていません。非公開が解かれても、入れて保存するまでは公開されません。
            </p>
            <ErrorFieldLinks fields={missingFieldLinks(missing)} />
          </>
        ) : null}
      </div>
    );
  }
  const isPublic = state === "public";
  return (
    <div className="flex flex-col gap-2 rounded-card bg-brand-surface p-4">
      <p>
        <StatusBadge kind={isPublic ? "selling" : "preparing"}>
          {isPublic ? "公開中" : "準備中"}
        </StatusBadge>
      </p>
      {isPublic ? (
        <>
          <p>お客さんに見えています。</p>
          <TextLink
            href={pagePath}
            className="inline-flex min-h-11 items-center self-start"
          >
            自分のページを見る
          </TextLink>
        </>
      ) : (
        <>
          <p>
            まだ公開されていません。下の項目を入力して保存すると、公開されます。公開されるまで、森びとの一覧と検索には出ません。店の情報とこだわりの記事も、お客さんには見えません。
          </p>
          <ErrorFieldLinks fields={missingFieldLinks(missing)} />
        </>
      )}
    </div>
  );
}

// 管理者がページを非公開にしていることと、その理由(FR-302)。森びとの情報の画面のいちばん上に示す。
// 理由は、管理者が入れた文のまま示す。記録を読めなかったとき(null)は、理由の行を出さない。
export function PageHiddenNotice({ reason }: { reason: string | null }) {
  return (
    <Notice
      kind="info"
      role="note"
      title="森町マルシェが、あなたのページを非公開にしています"
      className="mt-6"
    >
      <p>
        今は、お客さんには「準備中」と表示されています。商品と注文は、変わりません。
      </p>
      {reason !== null ? (
        <>
          <p className="mt-3 font-bold">理由</p>
          <p className="break-words whitespace-pre-wrap">{reason}</p>
        </>
      ) : null}
      <p className="mt-3">
        内容を修正すると、森町マルシェが確認して、非公開を解きます。
      </p>
    </Notice>
  );
}
