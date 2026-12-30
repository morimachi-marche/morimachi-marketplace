import type { Metadata } from "next";
import { Suspense } from "react";

import { buttonClass } from "@/components/button";
import { Card } from "@/components/card";
import { TextLink } from "@/components/text-link";
import {
  isPageFixReported,
  isPaymentsStopped,
  listOpenProducerInvitations,
  listProducers,
  type OpenInvitation,
} from "@/modules/producer";

import { adminAccessToken } from "../access-token";
import { cancelInvitation, resendInvitation } from "./actions";
import { InvitationForm } from "./invitation-form";
import { ProducerList } from "./producer-list-view";
import {
  INVITATION_RESULTS,
  PAGE_FIX_REPORTED_FILTER,
  PAYMENTS_STOPPED_FILTER,
  SHOP_APPLICATIONS_PATH,
} from "./state";

export const metadata: Metadata = {
  title: "森びと管理",
  robots: { index: false, follow: false },
};

// 生産者の一覧(SCR-047)。生産者を並べ、生産者の詳細(SCR-048)へ移る(FR-196)。
// 生産者の招待を送り、まだ受けられていない招待を送り直し、取り消す(FR-001、FR-219、FR-230、FR-231)。
// ダッシュボードの「Stripe が支払いの受け付けを止めている森びと」から開いたとき(?filter=payments_stopped)は、
// その生産者だけを示し、招待の欄は示さない(Issue #484。FR-136)。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。
export default function ProducersPage({
  searchParams,
}: PageProps<"/admin/producers">) {
  return (
    <main className="mx-auto w-full max-w-form-wide flex-1 px-4 py-8">
      <h1 className="font-heading text-title">森びと管理</h1>
      {/* ログインの状態は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <Producers searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Producers({
  searchParams,
}: Pick<PageProps<"/admin/producers">, "searchParams">) {
  const accessToken = await adminAccessToken();
  const [producers, invitations] = await Promise.all([
    listProducers(accessToken),
    listOpenProducerInvitations(accessToken),
  ]);
  const { result, filter } = await searchParams;
  if (filter === PAYMENTS_STOPPED_FILTER) {
    return (
      <ProducerList
        producers={producers.filter(isPaymentsStopped)}
        only="payments_stopped"
      />
    );
  }
  if (filter === PAGE_FIX_REPORTED_FILTER) {
    return (
      <ProducerList
        producers={producers.filter(isPageFixReported)}
        only="page_fix_reported"
      />
    );
  }
  const message =
    typeof result === "string" && Object.hasOwn(INVITATION_RESULTS, result)
      ? INVITATION_RESULTS[result as keyof typeof INVITATION_RESULTS]
      : null;

  return (
    <>
      {message && (
        <p
          role="status"
          className="mt-6 rounded-input border border-brand bg-brand-surface p-3"
        >
          {message}
        </p>
      )}

      <ProducerList producers={producers} only={null} />

      <section aria-labelledby="producer-invitation-heading" className="mt-10">
        <h2
          id="producer-invitation-heading"
          className="font-heading text-heading"
        >
          森びとを招待する
        </h2>
        <p className="mt-2">
          <TextLink
            href={SHOP_APPLICATIONS_PATH}
            className="inline-flex min-h-11 items-center"
          >
            出店の申し込みを見る
          </TextLink>
        </p>
        <InvitationForm />
      </section>

      <section aria-labelledby="open-invitations-heading" className="mt-10">
        <h2 id="open-invitations-heading" className="font-heading text-heading">
          まだ受けられていない招待
        </h2>
        {invitations.length === 0 ? (
          <p className="mt-4">まだ受けられていない招待はありません。</p>
        ) : (
          <ul className="mt-4 space-y-4">
            {invitations.map((invitation) => (
              <InvitationItem key={invitation.id} invitation={invitation} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

const dateTimeFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  dateStyle: "medium",
  timeStyle: "short",
});

function InvitationItem({ invitation }: { invitation: OpenInvitation }) {
  const headingId = `invitation-${invitation.id}`;
  return (
    <li aria-labelledby={headingId}>
      <Card className="p-4">
        <p id={headingId} className="font-bold break-all">
          {invitation.email}
        </p>
        <p className="mt-1 text-card text-text-muted">
          最後に送った日時:{" "}
          {dateTimeFormat.format(new Date(invitation.lastSentAt))}
          <br />
          招待した日時: {dateTimeFormat.format(new Date(invitation.invitedAt))}
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          <form action={resendInvitation}>
            <input type="hidden" name="invitationId" value={invitation.id} />
            <button
              type="submit"
              className={buttonClass({ variant: "outline", size: "sm" })}
            >
              送り直す
            </button>
          </form>
          <form action={cancelInvitation}>
            <input type="hidden" name="invitationId" value={invitation.id} />
            <button
              type="submit"
              className={buttonClass({ variant: "danger", size: "sm" })}
            >
              取り消す
            </button>
          </form>
        </div>
      </Card>
    </li>
  );
}
