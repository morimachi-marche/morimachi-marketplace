import type { AccountMenuState } from "@/components/site-menu";
import { getLoggedInMember } from "@/lib/current-member";
import { isActiveProducerMember } from "@/modules/producer";

// ページの上の枠のメニュー(src/components/site-menu.tsx)が、開いたときに呼ぶ入口(Issue #433)。
// 会員としてログインしているかと、森びとの役割があるかだけを返す。名前、メールアドレスなどは返さない。
// ページを作るときには確かめず、メニューを開いたときにだけ確かめる(どのページも、求めのたびに作り直さないため。NFR-017)。
// ログインの状態と役割は、求めのたびに、データベースで確かめる(基本設計書の AUTH-030)。
// アクセストークンの更新(src/proxy.ts)が先に動くよう、/api の下には置かない。
//
// ここで返す値は、メニューに出す項目を決めるためだけに使う。ログインしている人だけが使えるページと Server Actions は、
// それぞれの中で、もう一度確かめる。
export async function GET(): Promise<Response> {
  const member = await getLoggedInMember();
  const state: AccountMenuState = member
    ? { signedIn: true, producer: await isActiveProducerMember(member) }
    : { signedIn: false, producer: false };
  return Response.json(state, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
