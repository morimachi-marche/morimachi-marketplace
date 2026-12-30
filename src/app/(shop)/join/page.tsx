import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import {
  listNewestPublicProducers,
  producerPhotoUrl,
  SHOP_APPLICATION_MAX_LENGTHS,
} from "@/modules/producer";

import { submitApplication } from "./actions";
import { ShopApplicationForm } from "./application-form";
import { JoinView } from "./join-view";

export const metadata: Metadata = { title: "出店について" };

// 新しく出店した森びとを並べる数。
const NEW_PRODUCERS_COUNT = 4;

// 出店の案内のページ(SCR-076。Issue #434)。だれでも開け、ログインしていても、同じものを示す。
// 新しく出店した森びとは、開くたびに読む(OPS-001)。
export default function JoinPage() {
  return (
    <Suspense>
      <Join />
    </Suspense>
  );
}

async function Join() {
  // ビルドのときに森びとを読んでページを作らず、リクエストのたびに読むことを示す。
  await connection();
  const producers = await listNewestPublicProducers(NEW_PRODUCERS_COUNT);
  return (
    <JoinView
      newProducers={producers.map((producer) => ({
        producerId: producer.producerId,
        displayName: producer.displayName,
        offerings: producer.offerings,
        introductionHead: producer.introductionHead,
        photoUrl: producerPhotoUrl(producer.profilePhotoPath),
      }))}
    >
      <ShopApplicationForm
        action={submitApplication}
        maxLengths={SHOP_APPLICATION_MAX_LENGTHS}
      />
    </JoinView>
  );
}
