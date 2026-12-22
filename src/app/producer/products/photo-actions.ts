"use server";

import { getLoggedInMember } from "@/lib/current-member";
import type { PhotoUploadResult } from "@/lib/photo-file";
import { createProductPhotoUpload } from "@/modules/product";
import { getProducerScreenState } from "@/modules/producer";

// 商品の写真を1枚送るための URL を出す(FR-328、SYS-025)。送ってよい人(ログインを終えた、役割が外れていない森びと)かを確かめる。

export async function createPhotoUploadAction(): Promise<PhotoUploadResult> {
  const member = await getLoggedInMember();
  const producer = member ? await getProducerScreenState(member) : null;
  if (!member || !producer) {
    return { status: "signed_out" };
  }
  const upload = await createProductPhotoUpload({
    accessToken: member.accessToken,
    producerId: producer.producerId,
  });
  return { status: "ready", ...upload };
}
