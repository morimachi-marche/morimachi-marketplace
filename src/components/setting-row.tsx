import Link from "next/link";

// 設定のページ(森びとの基本設定、管理者のトップページの設定と基本設定)に並べる、項目の1行。
// 名前、何を決める画面かの短い説明、今の状態(あるとき)を示し、行の全体が、その画面へのリンクになる。
// ul の中に置く。ul には、border-t border-border を付ける。
export function SettingRow({
  href,
  title,
  note,
  status,
}: {
  href: string;
  title: string;
  note: string;
  status?: string;
}) {
  return (
    <li className="border-b border-border">
      <Link
        href={href}
        className="flex min-h-11 items-center justify-between gap-3 py-4 text-text no-underline hover:bg-brand-surface"
      >
        <span className="min-w-0">
          <span className="block font-bold">{title}</span>
          <span className="block text-note text-text-muted">{note}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {status ? (
            <span className="rounded-full bg-surface-muted px-3 py-0.5 text-note">
              {status}
            </span>
          ) : null}
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="text-text-muted"
          >
            <path d="M9 6l6 6-6 6" />
          </svg>
        </span>
      </Link>
    </li>
  );
}
