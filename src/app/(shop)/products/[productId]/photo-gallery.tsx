"use client";

import Image from "next/image";
import { useState } from "react";

// 商品の写真(FR-328)。大きい写真を1枚示し、下の小さい写真を押すと、その写真に替わる。写真が1枚のときは、小さい写真を示さない。
// 配置は、見た目の案(Issue #371)の「商品ページ」のとおり。写真の枠は、比率を決めておき、写真が届く前から大きさを取る(OPS-003)。
export function PhotoGallery({
  photoUrls,
  productName,
}: {
  photoUrls: readonly string[];
  productName: string;
}) {
  const [selected, setSelected] = useState(0);
  const total = photoUrls.length;
  return (
    <div className="flex flex-col gap-3">
      {/* スマートフォンとタブレットの幅でも、左右をほかの中身とそろえ、角を丸くする(写真だけが、画面の端まで広がらないようにする)。 */}
      <div className="px-4 pt-4 tablet:px-6 pc:px-0 pc:pt-0">
        <div className="relative aspect-photo w-full overflow-hidden rounded-card bg-photo">
          <Image
            key={photoUrls[selected]}
            src={photoUrls[selected]}
            alt={
              total > 1
                ? `${productName}の写真(${selected + 1}枚目)`
                : `${productName}の写真`
            }
            fill
            preload={selected === 0}
            sizes="(min-width: 1024px) 512px, (min-width: 600px) calc(100vw - 48px), calc(100vw - 32px)"
            className="object-cover"
          />
        </div>
      </div>
      {total > 1 ? (
        <ul
          aria-label="写真を選ぶ"
          className="flex flex-wrap gap-2 px-4 tablet:px-6 pc:px-0"
        >
          {photoUrls.map((url, index) => (
            <li key={url}>
              <button
                type="button"
                onClick={() => setSelected(index)}
                aria-label={`${index + 1}枚目の写真を示す`}
                aria-pressed={index === selected}
                className={`relative block size-16 overflow-hidden rounded-input border-2 bg-photo ${
                  index === selected ? "border-brand" : "border-transparent"
                }`}
              >
                <Image
                  src={url}
                  alt=""
                  fill
                  sizes="64px"
                  className="object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
