"use client";

import {
  Children,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

// カードを1段に並べ、横に送って見る並び(トップページのセクション)。
// 右端のカードを少し見せて、続きがあることを示す。指では横に送り、パソコンの幅では、左右の矢印でも送れる。
// 矢印は、送れる向きにだけ出す。キーボードでは、カードのリンクを順に移ると、並びが一緒に送られるため、矢印は読み上げと Tab の順に入れない。
// itemClass は、カード1枚の幅を決めるクラス(一度に見える枚数を、置く側が決める)。
export function CardRow({
  label,
  itemClass,
  children,
}: {
  // 並びの名前(読み上げに使う)。
  label: string;
  itemClass: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLUListElement>(null);
  const [canScroll, setCanScroll] = useState({ back: false, forward: false });

  const update = useCallback(() => {
    const list = ref.current;
    if (!list) {
      return;
    }
    const max = list.scrollWidth - list.clientWidth;
    setCanScroll({
      back: list.scrollLeft > 4,
      forward: list.scrollLeft < max - 4,
    });
  }, []);

  useEffect(() => {
    const list = ref.current;
    if (!list) {
      return;
    }
    update();
    list.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(list);
    return () => {
      list.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [update]);

  function scroll(direction: -1 | 1) {
    const list = ref.current;
    if (!list) {
      return;
    }
    // 見えている幅の分だけ送る。止まる位置は、カードの左端にそろう(scroll-snap)。
    list.scrollBy({ left: direction * list.clientWidth * 0.9 });
  }

  return (
    <div className="relative">
      <ul
        ref={ref}
        aria-label={label}
        className="-mx-4 flex snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] gap-3 overflow-x-auto px-4 pb-1 motion-safe:scroll-smooth tablet:-mx-6 tablet:scroll-px-6 tablet:gap-4 tablet:px-6 pc:mx-0 pc:scroll-px-0 pc:gap-6 pc:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {Children.map(children, (child) => (
          <li className={`min-w-0 shrink-0 snap-start ${itemClass}`}>
            {child}
          </li>
        ))}
      </ul>
      {(["back", "forward"] as const).map((direction) =>
        canScroll[direction] ? (
          <button
            key={direction}
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => scroll(direction === "back" ? -1 : 1)}
            className={`absolute top-1/2 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-white text-brand shadow-float hover:bg-brand-surface pc:flex ${
              direction === "back" ? "-left-5" : "-right-5"
            }`}
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path
                d={direction === "back" ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"}
              />
            </svg>
          </button>
        ) : null,
      )}
    </div>
  );
}
