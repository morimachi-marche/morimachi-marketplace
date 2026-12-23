"use client";

import { type ReactNode, useId, useState } from "react";

// 商品ページの「商品について」「森びとについて」の切り替え。配置は、見た目の案(Issue #371)の「商品ページ」のとおり。
// 中身は、どちらもページを作るときに入れておき(検索サイトと、画面を読み上げる道具が読めるよう)、選んでいないほうを隠す。
export function DetailTabs({
  tabs,
}: {
  tabs: readonly { label: string; content: ReactNode }[];
}) {
  const [selected, setSelected] = useState(0);
  const id = useId();
  return (
    <div>
      <div
        role="tablist"
        aria-label="商品と森びとの案内"
        className="grid border-b-2 border-brand"
        style={{
          gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))`,
        }}
      >
        {tabs.map((tab, index) => (
          <button
            key={tab.label}
            type="button"
            role="tab"
            id={`${id}-tab-${index}`}
            aria-selected={index === selected}
            aria-controls={`${id}-panel-${index}`}
            onClick={() => setSelected(index)}
            className={`flex min-h-12 items-center justify-center rounded-t-input text-body ${
              index === selected
                ? "bg-brand font-bold text-white"
                : "text-text-muted hover:bg-brand-surface"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab, index) => (
        <div
          key={tab.label}
          role="tabpanel"
          id={`${id}-panel-${index}`}
          aria-labelledby={`${id}-tab-${index}`}
          hidden={index !== selected}
          className="pt-6"
        >
          {tab.content}
        </div>
      ))}
    </div>
  );
}
