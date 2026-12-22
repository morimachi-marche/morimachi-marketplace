import { PHOTO_MAX_BYTES, PHOTO_MAX_EDGE } from "@/lib/photo-limits";

// 森びとが選んだ写真(商品の写真、森びとのページの画像)を、ブラウザーで JPEG に直して送る(FR-330、SYS-025)。
// 直すのは、スマートフォンの写真に入っている、撮影した場所などの情報を取り除くためである。写真は公開の場所に置くため、
// そのまま送ると、自宅で作業する森びとの住所が分かることがある。絵だけを描き直すと、これらの情報は写らない。
// 大きさも小さくなり、電波の弱い場所でも送りやすくなる。

// 写真を1枚送るための URL を求めた結果。サーバーの入口(Server Actions)が返す。
//   signed_out: ログインしていない、または森びとでない。画面で、ログインし直すことを案内する。
export type PhotoUploadResult =
  | { status: "ready"; path: string; uploadUrl: string }
  | { status: "signed_out" };

export const PHOTO_SIGNED_OUT_MESSAGE =
  "ログインの期限が切れています。別のタブでログインしてから、写真を選び直してください。";

export class PhotoFileError extends Error {
  constructor(readonly reason: "too_large" | "unreadable") {
    super(reason);
  }
}

// 選んだファイルを、JPEG に直す。長い辺は、PHOTO_MAX_EDGE までに縮める(小さい写真は、大きくしない)。
export async function toPhotoJpeg(file: File): Promise<Blob> {
  if (file.size > PHOTO_MAX_BYTES) {
    throw new PhotoFileError("too_large");
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    // 画像として読めないファイルは、ここで失敗する。写真の向き(EXIF)は、ブラウザーが直して描く。
    await image.decode();
    const { naturalWidth, naturalHeight } = image;
    if (naturalWidth === 0 || naturalHeight === 0) {
      throw new PhotoFileError("unreadable");
    }
    const scale = Math.min(
      1,
      PHOTO_MAX_EDGE / Math.max(naturalWidth, naturalHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) {
      throw new PhotoFileError("unreadable");
    }
    // JPEG は透明を持てないため、透明な部分(PNG など)は白にする。
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    if (!jpeg || jpeg.type !== "image/jpeg") {
      throw new PhotoFileError("unreadable");
    }
    return jpeg;
  } catch (error) {
    throw error instanceof PhotoFileError
      ? error
      : new PhotoFileError("unreadable");
  } finally {
    URL.revokeObjectURL(url);
  }
}

// サーバーが出した URL に、写真を送る。形は、supabase-js の uploadToSignedUrl と同じにする
// (API キーを使わないため、supabase-js のクライアントは作らない)。名前は写真ごとに違い、中身が変わらないため、長く残してよい。
export async function sendPhoto(uploadUrl: string, photo: Blob): Promise<void> {
  const body = new FormData();
  body.append("cacheControl", "31536000");
  body.append("", photo);
  const response = await fetch(uploadUrl, { method: "PUT", body });
  if (!response.ok) {
    throw new Error(`写真を送れませんでした: ${response.status}`);
  }
}

// 写真を加えられなかった理由を、画面に示す文にする。
export function photoProblemMessage(name: string, cause: unknown): string {
  if (cause instanceof PhotoFileError) {
    return cause.reason === "too_large"
      ? `「${name}」は、10MB を超えています。小さい写真を選んでください。`
      : `「${name}」は、写真として読み込めません。JPEG か PNG の写真を選んでください。`;
  }
  return `「${name}」を送れませんでした。電波のよい場所で、もう一度選んでください。`;
}
