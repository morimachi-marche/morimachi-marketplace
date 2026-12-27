import type { ReactNode } from "react";

import { BackLink } from "@/components/text-link";
import {
  getProducerDetail,
  getProducerPage,
  getProducerProfile,
  type ProducerDetail,
  type ProducerPage,
} from "@/modules/producer";

import { adminAccessToken } from "../../../access-token";
import {
  FEE_RATE_MESSAGES,
  producerDetailPath,
  PRODUCERS_PATH,
} from "../../state";

// 理由を入れるページ(公開停止にする、解除する)の両方で使う読み取りと表示。
export type PageVisibilityTarget = {
  producer: ProducerDetail;
  page: ProducerPage;
  displayName: string | null;
};

// 相手の森びとと、そのページの情報を読む。2段階目を終えた管理者だけが読める(AUTH-008、AUTH-013)。
// 記録にない森びとのときは、null を返す。
export async function readPageVisibilityTarget(
  producerId: string,
): Promise<PageVisibilityTarget | null> {
  const accessToken = await adminAccessToken();
  const producer = await getProducerDetail(accessToken, producerId);
  if (!producer) {
    return null;
  }
  const [profile, page] = await Promise.all([
    getProducerProfile(accessToken, producer.id),
    getProducerPage(accessToken, producer.id),
  ]);
  // ページの情報の行は、森びとの役割が付くときに作るため、行がないことは起きない。起きたときは、見つからないと示す。
  return page && { producer, page, displayName: profile?.displayName ?? null };
}

// 記録にない森びとは、このページの中に、見つからないと示す(森びとの詳細のページと同じ形)。
export function TargetNotFound() {
  return (
    <>
      <p role="alert" className="mt-6">
        {FEE_RATE_MESSAGES.not_found}
      </p>
      <p className="mt-4">
        <BackLink href={PRODUCERS_PATH}>森びとの一覧に戻る</BackLink>
      </p>
    </>
  );
}

// 操作できない状態のときの文と、詳細へ戻るリンク。
export function TargetUnavailable({
  producerId,
  children,
}: {
  producerId: string;
  children: ReactNode;
}) {
  return (
    <>
      <p role="alert" className="mt-6">
        {children}
      </p>
      <p className="mt-6">
        <BackLink href={producerDetailPath(producerId)}>
          森びとの詳細に戻る
        </BackLink>
      </p>
    </>
  );
}

// 相手の森びと。表示名がまだないときは、メールアドレスだけを示す。
export function TargetSummary({ target }: { target: PageVisibilityTarget }) {
  return (
    <dl className="mt-6 space-y-3">
      <div>
        <dt className="text-note text-text-muted">森びとの表示名</dt>
        <dd className="break-all">
          {target.displayName ?? "まだ入れていない"}
        </dd>
      </div>
      <div>
        <dt className="text-note text-text-muted">森びとのメールアドレス</dt>
        <dd className="break-all">{target.producer.email ?? "なし"}</dd>
      </div>
    </dl>
  );
}
