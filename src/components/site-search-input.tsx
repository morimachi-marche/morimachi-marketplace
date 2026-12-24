"use client";

import { usePathname, useSearchParams } from "next/navigation";
import type { InputHTMLAttributes } from "react";

import { readSearchKeyword } from "@/lib/search-keyword";

// 検索の欄の入力欄(site-search.tsx)。検索の結果のページを開いているときだけ、欄の中身を、今の検索の言葉(URL の q)にする。
// 言葉は、結果のページの見出しと同じく、前後の空白を除き、続いた空白を1つにして示す。受け付けない言葉(長すぎるなど)は、
// 直せるように、入れたままを示す。ほかのページでは、空にする。
// ページを移ったとき(別の言葉で検索したとき、結果のページを離れたとき)に、欄の中身を入れ直すため、key に、今の言葉を渡す。
export function SiteSearchInput({
  inputProps,
  searchPath,
}: {
  inputProps: InputHTMLAttributes<HTMLInputElement>;
  searchPath: string;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const raw = pathname === searchPath ? (params.get("q") ?? "") : "";
  const read = readSearchKeyword(raw);
  const keyword = read.kind === "ok" ? read.keyword : raw.trim();
  return <input key={keyword} {...inputProps} defaultValue={keyword} />;
}
