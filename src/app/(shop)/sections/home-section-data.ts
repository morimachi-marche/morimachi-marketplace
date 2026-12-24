import "server-only";

import type { PublicHomeSection } from "@/modules/admin";
import { producerPhotoUrl } from "@/modules/producer";

import type { ProducerCardData } from "../producers/producer-card";
import {
  type ProductCardData,
  toProductCards,
} from "../products/product-cards";

// トップページのセクション(Issue #436)に示す値。カードは、商品の一覧と森びとの一覧と同じ値にする
// (同じ商品が、ページによって違う見た目にならないようにするため)。
// total は、そのセクションで出せるものの全体の数である(カードの数より多いときに、「もっと見る」を出す)。
export type HomeSectionData = {
  sectionId: string;
  heading: string;
  note: string;
  total: number;
} & (
  | { kind: "product"; products: ProductCardData[] }
  | { kind: "producer"; producers: ProducerCardData[] }
);

export async function toHomeSectionData(
  section: PublicHomeSection,
): Promise<HomeSectionData> {
  const base = {
    sectionId: section.sectionId,
    heading: section.heading,
    note: section.note,
    total: section.total,
  };
  if (section.kind === "product") {
    return {
      ...base,
      kind: "product",
      products: await toProductCards(section.products),
    };
  }
  return {
    ...base,
    kind: "producer",
    producers: section.producers.map((producer) => ({
      producerId: producer.producerId,
      displayName: producer.displayName,
      offerings: producer.offerings,
      introductionHead: producer.introductionHead,
      photoUrl: producerPhotoUrl(producer.profilePhotoPath),
    })),
  };
}
