import type { Metadata } from "next";
import { Suspense } from "react";

import { PreparingPage } from "../preparing-page";
import { PRODUCER_SALES_PATH } from "../producer-paths";

const title = "売上と入金(仮)";

export const metadata: Metadata = { title };

// 売上と入金(SCR-042)。中身は、この機能を作る作業で作る。それまでは、準備中であることを示す(Issue #481)。
export default function ProducerSalesPage() {
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      {/* ログインの状態と生産者の役割は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <PreparingPage path={PRODUCER_SALES_PATH} title={title} />
      </Suspense>
    </main>
  );
}
