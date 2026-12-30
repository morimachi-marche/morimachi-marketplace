import type { Metadata } from "next";
import { Suspense } from "react";

import {
  listHandledShopApplications,
  listOpenShopApplications,
} from "@/modules/producer";

import { adminAccessToken } from "../../access-token";
import { declineApplicant, inviteApplicant } from "./actions";
import { ShopApplicationsView } from "./applications-view";
import { SHOP_APPLICATION_RESULTS } from "./state";

export const metadata: Metadata = {
  title: "出店の申し込み",
  robots: { index: false, follow: false },
};

// 出店の申し込みの一覧(SCR-077。Issue #434)。申し込んだ人に招待を送る(FR-001)か、招待しないかを選ぶ。
// 入口は、ダッシュボードの件数と、「森びと管理」の「出店の申し込みを見る」である。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。
export default function ShopApplicationsPage({
  searchParams,
}: PageProps<"/admin/producers/applications">) {
  return (
    <main className="mx-auto w-full max-w-form-wide flex-1 px-4 py-8">
      {/* ログインの状態は、リクエストのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <ShopApplications searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ShopApplications({
  searchParams,
}: Pick<PageProps<"/admin/producers/applications">, "searchParams">) {
  const accessToken = await adminAccessToken();
  const [open, handled] = await Promise.all([
    listOpenShopApplications(accessToken),
    listHandledShopApplications(accessToken),
  ]);
  const { result } = await searchParams;
  const message =
    typeof result === "string" &&
    Object.hasOwn(SHOP_APPLICATION_RESULTS, result)
      ? SHOP_APPLICATION_RESULTS[
          result as keyof typeof SHOP_APPLICATION_RESULTS
        ]
      : null;
  return (
    <ShopApplicationsView
      message={message}
      open={open}
      handled={handled}
      inviteForm={(applicationId, button) => (
        <form action={inviteApplicant}>
          <input type="hidden" name="applicationId" value={applicationId} />
          {button}
        </form>
      )}
      declineForm={(applicationId, button) => (
        <form action={declineApplicant}>
          <input type="hidden" name="applicationId" value={applicationId} />
          {button}
        </form>
      )}
    />
  );
}
