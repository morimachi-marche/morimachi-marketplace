import Image from "next/image";

// カルーセルの画像1枚の見た目(Issue #448)。トップページ(SCR-061)のカルーセルと、管理者の画面の、登録する画像の見え方の確かめで使う。
// 写真は、商品の写真と同じ比率(4:3)で、枠いっぱいに切り抜いて示す。見出しと一言は、写真の下側を暗くして、白い文字で重ねる
// (写真の明るさに関わらず、読めるようにするため)。言葉を画像に描き込まないのは、管理者が、写真を用意するだけで登録できるようにするためである。
export function CarouselSlide({
  photoUrl,
  heading,
  note,
  sizes,
  preload = false,
}: {
  // 写真の URL。まだ選んでいないときは null(管理者の画面)。
  photoUrl: string | null;
  heading: string;
  note: string;
  sizes: string;
  // 最初に見える画像を、先に読み込む(ページの最初に見える画像。LCP)。
  preload?: boolean;
}) {
  return (
    <span className="relative block aspect-photo overflow-hidden rounded-card bg-photo">
      {photoUrl ? (
        <Image
          src={photoUrl}
          // 写真の説明は、重ねた見出しが受け持つ。
          alt=""
          fill
          sizes={sizes}
          preload={preload}
          // 手元で選んだばかりの画像(管理者の画面)は、大きさを変えずに示す。
          unoptimized={photoUrl.startsWith("blob:")}
          className="object-cover"
        />
      ) : null}
      <span className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-[linear-gradient(to_top,rgba(0,0,0,0.72),rgba(0,0,0,0.45)_55%,rgba(0,0,0,0))] px-4 pt-10 pb-3 text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.35)]">
        <span className="font-heading text-heading break-words">{heading}</span>
        {note ? <span className="text-note break-words">{note}</span> : null}
      </span>
    </span>
  );
}
