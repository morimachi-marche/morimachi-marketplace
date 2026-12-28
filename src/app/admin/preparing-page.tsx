import { requireSignedInAdmin } from "@/lib/current-admin";

// まだ中身のない画面(問い合わせ、不審請求と返金、お知らせ、措置のページの更新、スタッフの管理)に示す、準備中のページ(Issue #483)。
// 中身は、それぞれの機能を作る作業で作る。それまでは、名前に「(仮)」を付け、このページを開く。
// 2段階目を終えた管理者だけが開ける(AUTH-008、AUTH-013)。
export async function AdminPreparingPage({ title }: { title: string }) {
  await requireSignedInAdmin();
  return (
    <>
      <h1 className="font-heading text-title">{title}</h1>
      <p className="mt-6">この画面は、準備中です。</p>
    </>
  );
}
