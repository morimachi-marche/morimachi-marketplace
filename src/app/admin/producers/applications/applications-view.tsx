import type { ReactNode } from "react";

import { buttonClass } from "@/components/button";
import { Card } from "@/components/card";
import { BackLink } from "@/components/text-link";

import { formatAdminDateTime } from "../../date-time";
import { PRODUCERS_PATH } from "../state";

export type ShopApplicationData = {
  applicationId: string;
  applicantName: string;
  shopName: string;
  email: string;
  items: string;
  appliedAt: string;
};

export type HandledShopApplicationData = ShopApplicationData & {
  result: "invited" | "declined";
  handledAt: string;
};

const RESULT_LABELS = {
  invited: "招待を送った",
  declined: "招待しない",
} as const;

// 出店の申し込みの一覧(SCR-077。Issue #434)の中身。ページ(page.tsx)が読んだ値を受け取って示すだけにする。
// まだ対応していない申し込みを、届いた日時の古い順に、対応した申し込みを、対応した日時の新しい順に並べる。
// message は、操作の結果である。
export function ShopApplicationsView({
  message,
  open,
  handled,
  inviteForm,
  declineForm,
}: {
  message: string | null;
  open: readonly ShopApplicationData[];
  handled: readonly HandledShopApplicationData[];
  inviteForm: (applicationId: string, button: ReactNode) => ReactNode;
  declineForm: (applicationId: string, button: ReactNode) => ReactNode;
}) {
  return (
    <>
      <p>
        <BackLink href={PRODUCERS_PATH}>森びと管理に戻る</BackLink>
      </p>
      <h1 className="mt-2 font-heading text-title">出店の申し込み</h1>
      {message && (
        <p
          role="status"
          className="mt-6 rounded-input border border-brand bg-brand-surface p-3"
        >
          {message}
        </p>
      )}

      <section aria-labelledby="open-applications-heading" className="mt-8">
        <h2
          id="open-applications-heading"
          className="font-heading text-heading"
        >
          まだ対応していない申し込み
        </h2>
        {open.length === 0 ? (
          <p className="mt-4">まだ対応していない申し込みは、ありません。</p>
        ) : (
          <>
            <p className="mt-2 text-card text-text-muted">
              「招待を送る」を押すと、すぐに招待のメールが届きます。「招待しない」を押しても、相手には何も届きません。
            </p>
            <ul className="mt-4 space-y-4">
              {open.map((application) => (
                <li key={application.applicationId}>
                  <Card className="p-4">
                    <Application application={application} />
                    <div className="mt-4 flex flex-wrap gap-3">
                      {inviteForm(
                        application.applicationId,
                        <button
                          type="submit"
                          aria-label={`${application.shopName}に招待を送る`}
                          className={buttonClass()}
                        >
                          招待を送る
                        </button>,
                      )}
                      {declineForm(
                        application.applicationId,
                        <button
                          type="submit"
                          aria-label={`${application.shopName}を招待しない`}
                          className={buttonClass({ variant: "subtle" })}
                        >
                          招待しない
                        </button>,
                      )}
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {handled.length > 0 ? (
        <section
          aria-labelledby="handled-applications-heading"
          className="mt-10"
        >
          <h2
            id="handled-applications-heading"
            className="font-heading text-heading"
          >
            対応した申し込み
          </h2>
          <p className="mt-2 text-card text-text-muted">
            対応した日から30日たつと、自動で消えます。
          </p>
          <ul className="mt-4 space-y-4">
            {handled.map((application) => (
              <li key={application.applicationId}>
                <Card className="p-4">
                  <p className="mb-2 flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-full border px-3 py-0.5 text-note leading-normal font-bold ${
                        application.result === "invited"
                          ? "border-brand bg-brand-surface text-brand-dark"
                          : "border-border-strong bg-surface-muted text-text"
                      }`}
                    >
                      {RESULT_LABELS[application.result]}
                    </span>
                    <span className="text-note text-text-muted">
                      {formatAdminDateTime(application.handledAt)}
                    </span>
                  </p>
                  <Application application={application} />
                </Card>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

function Application({ application }: { application: ShopApplicationData }) {
  return (
    <>
      <h3 className="font-heading text-price break-words">
        {application.shopName}
      </h3>
      <p className="mt-1 text-card break-words">{application.applicantName}</p>
      <p className="text-card break-all">{application.email}</p>
      <p className="mt-3 text-note font-bold text-text-muted">商品やサービス</p>
      <p className="break-words whitespace-pre-wrap">{application.items}</p>
      <p className="mt-2 text-note text-text-muted">
        {formatAdminDateTime(application.appliedAt)} に届いた
      </p>
    </>
  );
}
