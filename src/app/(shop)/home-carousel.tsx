"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { CarouselSlide } from "@/components/carousel-slide";

// トップページのカルーセル(Issue #448)。管理者が登録した画像を、ページのいちばん上に、横に流して示す。
// 中央の1枚をはっきり見せ、両隣を、少し小さく、薄くして見せる(続きがあることと、今見る1枚を示すため)。
// 写真の幅は、下のセクションのカードの、約1.4〜1.5倍にする(主役と分かり、同じページの部品としてそろって見える大きさ)。
// 5秒ごとに、次の画像へ送る。「止める」で止められ、指やマウスが乗っている間、キーボードで中を操作している間も止まる
// (読んでいる途中で流れないようにするため。WCAG 2.2 の 2.2.2)。動きを減らす設定の人には、最初から流さない。
// 指では横に送り、パソコンの幅では、左右の矢印でも送れる。下の点で、見たい画像へ移れる。

export type HomeCarouselSlideData = {
  slideId: string;
  photoUrl: string;
  heading: string;
  note: string;
  // 押したときに移る先(このサイトの中の道)。
  href: string;
};

const INTERVAL_MS = 5000;
// 1枚の幅。スマートフォンの幅で 76%、タブレットの幅で 340px まで、パソコンの幅で 380px まで。
const WIDTH_CLASS =
  "[--slide-width:76%] tablet:[--slide-width:min(48%,340px)] pc:[--slide-width:min(34%,380px)]";
const SIZES = "(min-width: 1024px) 380px, (min-width: 600px) 340px, 76vw";

// 動きを減らす設定(OS の設定)にしているかを読む。
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
function subscribeReducedMotion(onChange: () => void): () => void {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function HomeCarousel({
  slides,
}: {
  slides: readonly HomeCarouselSlideData[];
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const [current, setCurrent] = useState(0);
  // 動きを減らす設定の人には、最初から流さない。「止める」「再生する」のボタンで選んだあとは、選んだほうにする。
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
  const [chosen, setChosen] = useState<boolean | null>(null);
  const playing = chosen ?? !reducedMotion;
  // 指、マウス、キーボードで触れている間は、流すのを止める。
  const [held, setHeld] = useState(false);
  const many = slides.length > 1;

  const show = useCallback(
    (index: number) => {
      const list = listRef.current;
      if (!list || slides.length === 0) {
        return;
      }
      const next = (index + slides.length) % slides.length;
      const slide = list.children[next];
      if (!(slide instanceof HTMLElement)) {
        return;
      }
      // ページを縦に動かさないよう、並びの中だけを横に送る(scrollIntoView は使わない)。
      list.scrollTo({
        left: slide.offsetLeft - (list.clientWidth - slide.clientWidth) / 2,
      });
    },
    [slides.length],
  );

  // 中央にある画像を、今の1枚にする(指で送ったときも、点と見た目を合わせる)。
  useEffect(() => {
    const list = listRef.current;
    if (!list) {
      return;
    }
    const update = () => {
      const middle = list.scrollLeft + list.clientWidth / 2;
      let nearest = 0;
      let distance = Number.POSITIVE_INFINITY;
      Array.from(list.children).forEach((child, index) => {
        if (child instanceof HTMLElement) {
          const gap = Math.abs(
            child.offsetLeft + child.clientWidth / 2 - middle,
          );
          if (gap < distance) {
            distance = gap;
            nearest = index;
          }
        }
      });
      setCurrent(nearest);
    };
    update();
    list.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      list.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [slides.length]);

  useEffect(() => {
    if (!many || !playing || held) {
      return;
    }
    const timer = window.setInterval(() => {
      // ほかのタブを見ている間は、送らない。
      if (!document.hidden) {
        show(current + 1);
      }
    }, INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [many, playing, held, current, show]);

  if (slides.length === 0) {
    return null;
  }
  return (
    <section
      aria-roledescription="カルーセル"
      aria-label="おすすめ"
      className={`relative pt-4 ${WIDTH_CLASS}`}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onPointerDown={() => setHeld(true)}
      onPointerUp={(event) => {
        // 指を離したら、また流す(マウスは、乗っている間は止めたままにする)。
        if (event.pointerType !== "mouse") {
          setHeld(false);
        }
      }}
      onPointerCancel={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setHeld(false);
        }
      }}
    >
      <ul
        ref={listRef}
        className="relative flex snap-x snap-mandatory scroll-px-[calc((100%-var(--slide-width))/2)] [scrollbar-width:none] gap-3 overflow-x-auto px-[calc((100%-var(--slide-width))/2)] motion-safe:scroll-smooth tablet:gap-4 pc:gap-5 [&::-webkit-scrollbar]:hidden"
      >
        {slides.map((slide, index) => (
          <li
            key={slide.slideId}
            aria-roledescription="スライド"
            aria-label={`${slides.length}枚のうち${index + 1}枚目`}
            className={`w-full min-w-0 shrink-0 snap-center transition-[scale,opacity] duration-300 motion-reduce:transition-none ${
              index === current ? "" : "scale-94 opacity-70"
            }`}
          >
            <Link
              href={slide.href}
              className="block rounded-card text-white no-underline"
            >
              <CarouselSlide
                photoUrl={slide.photoUrl}
                heading={slide.heading}
                note={slide.note}
                sizes={SIZES}
                preload={index === 0}
              />
            </Link>
          </li>
        ))}
      </ul>
      {many ? (
        <>
          {(["back", "forward"] as const).map((direction) => (
            <button
              key={direction}
              type="button"
              // キーボードでは、画像のリンクを順に移ると、並びが一緒に送られるため、矢印は読み上げと Tab の順に入れない。
              tabIndex={-1}
              aria-hidden="true"
              onClick={() => show(current + (direction === "back" ? -1 : 1))}
              className={`absolute top-[calc(50%-36px)] hidden size-11 items-center justify-center rounded-full border border-border bg-white text-brand shadow-float hover:bg-brand-surface pc:flex ${
                direction === "back"
                  ? "left-[calc((100%-var(--slide-width))/2-22px)]"
                  : "right-[calc((100%-var(--slide-width))/2-22px)]"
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
          ))}
          <div className="flex items-center justify-center gap-1 pt-1">
            {slides.map((slide, index) => (
              <button
                key={slide.slideId}
                type="button"
                aria-label={`${index + 1}枚目の画像を見る`}
                aria-current={index === current ? "true" : undefined}
                onClick={() => show(index)}
                className="group flex size-11 items-center justify-center"
              >
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full bg-border-strong group-aria-[current]:size-2.5 group-aria-[current]:bg-brand"
                />
              </button>
            ))}
            <button
              type="button"
              onClick={() => setChosen(!playing)}
              className="ml-2 min-h-11 rounded-full border border-border bg-white px-3 text-note font-bold text-text hover:bg-brand-surface"
            >
              {playing ? "止める" : "再生する"}
            </button>
          </div>
        </>
      ) : null}
    </section>
  );
}
