import { StatusBadge } from "@/components/status-badge";
import { ErrorFieldLinks } from "@/components/submit-result";
import { TextLink } from "@/components/text-link";
import type { PagePublishField } from "@/modules/producer";

import { missingFieldLinks } from "./state";

// 森びとのページが公開中か準備中かを示す(FR-294)。準備中のときは、足りない項目を並べ、押すとその欄に移る。
// 自分のページへのリンクは、公開中のときだけ示す(準備中のページを開いても、準備中としか出ないため)。
export function PageStatus({
  missing,
  pagePath,
}: {
  missing: PagePublishField[];
  pagePath: string;
}) {
  const isPublic = missing.length === 0;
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
            まだ、お客さんには見えていません。次の項目を入れて保存すると、公開されます。
          </p>
          <ErrorFieldLinks fields={missingFieldLinks(missing)} />
        </>
      )}
    </div>
  );
}
