// ボタンの見た目の決まり(globals.css の「部品の決まり」)。<button> と <Link> の両方に同じ見た目を付けるため、クラスを返す関数にする。
// 高さは 48px(表の中などの小は 40px)、角は丸、文字は 15px の太字。押す場所は、どれも 44px 以上にする。
// 購入のボタン(柿色)は、購入の操作だけに使い、1つの画面に1つまでにする。
export type ButtonVariant =
  | "primary" // 主なボタン(濃い緑)
  | "buy" // 購入のボタン(柿色)
  | "outline" // 枠だけのボタン
  | "subtle" // 控えめなボタン
  | "danger" // 消す操作のボタン(赤い枠)
  | "text"; // 文字だけのボタン

export type ButtonSize = "md" | "sm";

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-full font-bold text-body leading-none no-underline transition-colors " +
  "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-info " +
  "disabled:cursor-not-allowed aria-disabled:cursor-not-allowed";

const SIZES: Record<ButtonSize, string> = {
  md: "min-h-12",
  sm: "min-h-10",
};

// 横の余白。横いっぱいのボタンは、幅を並びが決めるため、余白を小さくし、2つ並べたときにも文字が折り返さないようにする
// (画面の案の、2つ並べたボタンの余白 8px)。
const PADDINGS: Record<ButtonSize, string> = {
  md: "px-7",
  sm: "px-5",
};

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-brand text-white hover:bg-brand-dark active:bg-brand-dark disabled:bg-disabled disabled:text-text-muted",
  buy: "bg-buy text-white hover:bg-buy-dark active:bg-buy-dark disabled:bg-disabled disabled:text-text-muted",
  outline:
    "border-2 border-brand bg-white text-brand hover:bg-brand-surface active:bg-brand-surface disabled:border-disabled disabled:text-text-muted",
  subtle:
    "bg-surface-muted text-text hover:bg-disabled active:bg-disabled disabled:text-text-muted",
  danger:
    "border-2 border-error bg-white text-error hover:bg-error-surface active:bg-error-surface disabled:border-disabled disabled:text-text-muted",
  text: "min-h-11 px-0 text-brand underline hover:text-brand-dark disabled:text-text-muted",
};

export function buttonClass({
  variant = "primary",
  size = "md",
  fullWidth = false,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
} = {}): string {
  const size_ =
    variant === "text"
      ? ""
      : `${SIZES[size]} ${fullWidth ? "px-2" : PADDINGS[size]}`;
  return [BASE, size_, VARIANTS[variant], fullWidth ? "w-full" : ""]
    .filter(Boolean)
    .join(" ");
}
