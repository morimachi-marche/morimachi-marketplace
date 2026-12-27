import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { resendUnsentNotifications } from "@/modules/notification";
import { replaceHiddenProducerPagePhotos } from "@/modules/producer";
import { replaceHiddenProductPhotos } from "@/modules/product";

// 5分ごとの期限で動く処理の入口(基本設計書の OPS-030)。だれの求めかを確かめ、モジュールを呼ぶだけにする(SYS-050)。
// 処理は、同じ回が2度呼ばれても、遅れて呼ばれても、同じ結果になるように作ってある(SYS-024、OPS-032)。

// next.config.ts の cacheComponents により、求めの中身を読む入口は、呼び出しのたびに動く(結果を残しておかない)。

export async function GET(request: Request): Promise<Response> {
  if (
    !isAuthorizedCronRequest(
      request.headers.get("authorization"),
      process.env.CRON_SECRET,
    )
  ) {
    return new Response("Unauthorized", { status: 401 });
  }

  // 1つの処理が失敗しても、ほかの処理は行う。
  let ok = true;

  try {
    // メールの送り直し(OPS-035)。
    await resendUnsentNotifications();
  } catch (error) {
    console.error("5分ごとの処理に失敗した: メールの送り直し", error);
    ok = false;
  }

  try {
    // 管理者が公開停止にしたページの画像のうち、置き換えが終わっていないものを置き換える(OPS-051)。
    const result = await replaceHiddenProducerPagePhotos();
    if (result.failed > 0) {
      ok = false;
    }
  } catch (error) {
    console.error(
      "5分ごとの処理に失敗した: 公開停止にしたページの画像の置き換え",
      error,
    );
    ok = false;
  }

  try {
    // 管理者が公開停止にした商品の写真のうち、置き換えが終わっていないものを置き換える(OPS-051)。
    const result = await replaceHiddenProductPhotos();
    if (result.failed > 0) {
      ok = false;
    }
  } catch (error) {
    console.error(
      "5分ごとの処理に失敗した: 公開停止にした商品の写真の置き換え",
      error,
    );
    ok = false;
  }

  return Response.json({ ok }, { status: ok ? 200 : 500 });
}
