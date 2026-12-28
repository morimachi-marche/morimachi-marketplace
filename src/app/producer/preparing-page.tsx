import { requireProducer } from "@/lib/current-producer";

// まだ中身のない画面(注文一覧、売上と入金)に示す、準備中のページ(Issue #481)。
// 中身は、それぞれの機能を作る作業で作る。それまでは、メニューの名前に「(仮)」を付け、このページを開く。
// 生産者でない会員には、生産者の画面の見出しを示さない(requireProducer)。
export async function PreparingPage({
  path,
  title,
}: {
  path: string;
  title: string;
}) {
  await requireProducer(path);
  return (
    <>
      <h1 className="font-heading text-title">{title}</h1>
      <p className="mt-6">この画面は、準備中です。</p>
    </>
  );
}
