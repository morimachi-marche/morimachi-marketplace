"use server";

import { getLoggedInMember } from "@/lib/current-member";
import type { PhotoUploadResult } from "@/lib/photo-file";
import {
  createProducerPhotoUpload,
  getProducerScreenState,
} from "@/modules/producer";

// 森びとのページの画像を1枚送るための URL を出す(FR-289、FR-290、SYS-025)。
// 送ってよい人(ログインを終えた、役割が外れていない森びと)かを確かめる。
export async function createProducerPhotoUploadAction(): Promise<PhotoUploadResult> {
  const member = await getLoggedInMember();
  const producer = member ? await getProducerScreenState(member) : null;
  if (!member || !producer) {
    return { status: "signed_out" };
  }
  const upload = await createProducerPhotoUpload({
    accessToken: member.accessToken,
    producerId: producer.producerId,
  });
  return { status: "ready", ...upload };
}
