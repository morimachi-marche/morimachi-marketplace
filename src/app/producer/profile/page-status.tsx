import Link from "next/link";

import { buttonClass } from "@/components/button";
import { Notice } from "@/components/notice";
import { CopyUrlButton, ShareButton } from "@/components/share-button";
import { StatusBadge } from "@/components/status-badge";
import { ErrorFieldLinks, SubmitResult } from "@/components/submit-result";
import { TextLink } from "@/components/text-link";
import type { PagePublishField, ProducerPageState } from "@/modules/producer";

import { HideFixReport, HideFixReported } from "../hide-fix-report";
import { HideReasons, type ShownHideReason } from "../products/hidden-notice";
import { isFixReported } from "../products/state";
import { reportPageFixAction } from "./actions";
import { PublishPageButton, UnpublishPage } from "./page-publish-controls";
import { missingFieldLinks, PAGE_PREVIEW_PATH, PAGE_STATUS_ID } from "./state";

// 森びとのページが公開中か、準備中か、公開停止かと、公開の操作を示す(FR-294、FR-301、FR-334、FR-335)。
// 準備中: プレビューと「ページを公開する」。公開の5つの項目が足りないときは、足りない項目を並べ(押すとその欄に移る)、公開のボタンは押せない。
// 公開中: 自分のページへのリンク、ページを知らせる「シェアする」と「URL をコピー」(FR-309)、「準備中にする」。
// 「シェアする」は、公開中にだけ示す。準備中と公開停止のページは、広めても、お客さんには「準備中」と表示されるためである。
// 公開停止: 管理者だけが解除できるため、公開の操作は出さない。解除されると、公開停止にする前の状態に戻る(FR-305)。
// 公開停止の理由は、この画面のいちばん上の帯(PageHiddenNotice)に示す。
export function PageStatus({
  state,
  published,
  missing,
  pagePath,
  pageUrl,
  shareText,
  result,
}: {
  state: ProducerPageState;
  // 森びとがページを公開しているか(公開停止の間も、公開した状態は残る)。
  published: boolean;
  missing: PagePublishField[];
  pagePath: string;
  // 森びとのページの URL(https から)と、「シェアする」に添える文。
  pageUrl: string;
  shareText: string;
  // 公開の操作の結果の文。ないときは null。
  result: string | null;
}) {
  // 操作の結果。この枠は画面の途中にあるため、結果が画面の外にあれば、見える所まで画面を動かす(SubmitResult)。
  const resultNotice = (
    <SubmitResult pending={false}>
      {result ? <Notice kind="info">{result}</Notice> : null}
    </SubmitResult>
  );
  const preview = (
    <Link
      href={PAGE_PREVIEW_PATH}
      className={buttonClass({ variant: "outline", fullWidth: true })}
    >
      プレビューを見る
    </Link>
  );
  if (state === "hidden") {
    return (
      <div
        id={PAGE_STATUS_ID}
        className="flex scroll-mt-4 flex-col gap-3 rounded-card bg-brand-surface p-4"
      >
        <p>
          <StatusBadge kind="stopped">公開停止</StatusBadge>
        </p>
        <p>
          森町マルシェが公開停止にしているため、お客さんには見えていません。理由は、この画面のいちばん上にあります。内容は、このまま編集できます。
        </p>
        {published ? (
          <p>公開停止が解除されると、ページは公開に戻ります。</p>
        ) : (
          <>
            <p>
              公開停止が解除されたあと、「ページを公開する」を押すと公開されます。
            </p>
            {missing.length > 0 ? (
              <>
                <p>次の項目は、まだ入っていません。</p>
                <ErrorFieldLinks fields={missingFieldLinks(missing)} />
              </>
            ) : null}
          </>
        )}
        <div>{preview}</div>
      </div>
    );
  }
  if (state === "public") {
    return (
      <div
        id={PAGE_STATUS_ID}
        className="flex scroll-mt-4 flex-col gap-3 rounded-card bg-brand-surface p-4"
      >
        <p>
          <StatusBadge kind="selling">公開中</StatusBadge>
        </p>
        {resultNotice}
        <p>
          お客さんに見えています。内容を編集して保存すると、すぐにお客さんの表示に反映されます。
        </p>
        <TextLink
          href={pagePath}
          className="inline-flex min-h-11 items-center self-start"
        >
          自分のページを見る
        </TextLink>
        <section
          aria-labelledby="producer-share-heading"
          className="flex flex-col gap-3 border-t border-border pt-3"
        >
          <h3 id="producer-share-heading" className="font-bold">
            あなたのページを、Instagram や LINE で知らせましょう
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <ShareButton
              url={pageUrl}
              text={shareText}
              variant="primary"
              fullWidth
            />
            <CopyUrlButton url={pageUrl} fullWidth />
          </div>
        </section>
        <div className="border-t border-border pt-3">
          <UnpublishPage />
        </div>
      </div>
    );
  }
  const ready = missing.length === 0;
  return (
    <div
      id={PAGE_STATUS_ID}
      className="flex scroll-mt-4 flex-col gap-3 rounded-card bg-brand-surface p-4"
    >
      <p>
        <StatusBadge kind="preparing">準備中</StatusBadge>
      </p>
      {resultNotice}
      {ready ? (
        <p>
          まだ公開されていません。「プレビューを見る」で、お客さんからの見え方を確かめてから、「ページを公開する」を押してください。
        </p>
      ) : (
        <>
          <p>
            まだ公開されていません。下の項目を入力して保存すると、ページを公開できます。
          </p>
          <ErrorFieldLinks fields={missingFieldLinks(missing)} />
        </>
      )}
      <p>
        公開するまで、森びとの一覧と検索には出ません。店の情報とこだわりの記事も、お客さんには見えません。
      </p>
      <div className="grid grid-cols-1 gap-2 tablet:grid-cols-2">
        {preview}
        <PublishPageButton disabled={!ready} />
      </div>
    </div>
  );
}

// 管理者がページを公開停止にしていることと、その理由(FR-302)。森びとの情報の画面のいちばん上に示す。
// 解除されていない公開停止の理由を、すべて示す(Issue #492)。理由は、管理者が入れた文のまま示す。記録を読めなかったとき(空)は、理由を出さない。
// 案内の中に、修正を報告するボタンを置く(Issue #478)。すべての理由について報告が済んでいる間は、報告を求める文とボタンを出さず、
// 報告した直後だけ、ボタンのあった場所に、結果の文(reportResult)を示す。
export function PageHiddenNotice({
  hides,
  reportResult,
}: {
  hides: ShownHideReason[];
  reportResult: string | null;
}) {
  return (
    <Notice
      kind="info"
      role="note"
      title="森町マルシェが、あなたのページを公開停止にしています"
      className="mt-6"
    >
      <p>
        今は、お客さんには「準備中」と表示されています。商品と注文は、変わりません。
      </p>
      {hides.length > 0 ? <HideReasons hides={hides} /> : null}
      <p className="mt-3">
        公開停止の基準は、
        <TextLink href="/producer-terms">利用規約(販売者向け)</TextLink>
        をご確認ください。
      </p>
      {isFixReported(hides) ? (
        reportResult ? (
          <HideFixReported result={reportResult} />
        ) : null
      ) : (
        <>
          <p className="mt-3">
            {hides.length > 1 ? "すべての理由について、" : ""}
            内容を修正して保存したあと、下の「修正を報告する」を押してください。森町マルシェが確認して、公開停止を解除します。
          </p>
          {hides.length > 0 ? (
            <HideFixReport
              action={reportPageFixAction}
              hideRecordIds={hides.map((hide) => hide.recordId)}
            />
          ) : null}
        </>
      )}
    </Notice>
  );
}
