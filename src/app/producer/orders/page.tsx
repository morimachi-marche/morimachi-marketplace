import type { Metadata } from "next";
import { Suspense } from "react";

import { PreparingPage } from "../preparing-page";
import { PRODUCER_ORDERS_PATH } from "../producer-paths";

const title = "注文一覧(仮)";

export const metadata: Metadata = { title };

// 注文一覧(SCR-033)。中身は、この機能を作る作業で作る。それまでは、準備中であることを示す(Issue #481)。
export default function ProducerOrdersPage() {
  return (
    <main className="mx-auto w-full max-w-form flex-1 px-4 py-8">
      {/* ログインの状態と生産者の役割は、求めのたびに確かめるため、Suspense の中で読む(Next.js の Cache Components) */}
      <Suspense>
        <PreparingPage path={PRODUCER_ORDERS_PATH} title={title} />
      </Suspense>
    </main>
  );
}
