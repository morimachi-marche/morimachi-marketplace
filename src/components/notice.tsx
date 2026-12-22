import type { ReactNode } from "react";

// 知らせの帯(globals.css の「部品の決まり」)。種類は2つだけにする。
// - error: 送ったあとの誤り。赤い帯。送信のボタンのすぐ上に置き、直す項目の数を示す。
// - info: 購入や操作に関わる大事な案内と、保存の結果。案内の色の帯。フォームの保存の結果は、送信のボタンのすぐ上に置く。
// 色だけで伝えず、必ずアイコンを添える。赤は、誤りと守ってほしい注意だけに使い、宣伝には使わない。
// 欄に関わる1行の注意は、帯にせず、Field の補足に書く。
export type NoticeKind = "error" | "info";

const KINDS: Record<NoticeKind, { box: string; icon: string }> = {
  error: { box: "border-error bg-error-surface", icon: "text-error" },
  info: { box: "border-info bg-info-surface", icon: "text-info" },
};

// role は、初めから画面にある補足の案内(読み上げで割り込ませない)に "note" を渡すときだけ使う。
export function Notice({
  kind,
  title,
  children,
  className,
  role,
}: {
  kind: NoticeKind;
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
  role?: "note";
}) {
  const style = KINDS[kind];
  return (
    <div
      role={role ?? (kind === "error" ? "alert" : "status")}
      className={`flex items-start gap-3 rounded-input border-l-4 p-4 text-body text-text ${style.box} ${className ?? ""}`}
    >
      <NoticeIcon kind={kind} className={`mt-0.5 shrink-0 ${style.icon}`} />
      <div className="min-w-0 space-y-1">
        {title ? <p className="font-bold">{title}</p> : null}
        {children ? <div>{children}</div> : null}
      </div>
    </div>
  );
}

// 誤りの帯の題名。直す項目の数を示す(議事録_2026_1219)。
// 誤りがすべて、必須の欄が空のもの(チェックしていない同意を含む)のときは、その言い方にする。
export function errorCountTitle(
  count: number,
  { allMissing }: { allMissing: boolean },
): string {
  return allMissing
    ? `入力していない必須の項目が${count}つあります。`
    : `直す項目が${count}つあります。赤い文字の欄を直してください。`;
}

function NoticeIcon({
  kind,
  className,
}: {
  kind: NoticeKind;
  className: string;
}) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="9" />
      {kind === "error" ? (
        <path d="M12 7v6M12 16.5v.5" />
      ) : (
        <path d="M12 11v6M12 7.5v.5" />
      )}
    </svg>
  );
}
