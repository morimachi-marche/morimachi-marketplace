import type { Page } from "@playwright/test";

// 商品の写真のテストに使う、撮影した場所の情報(EXIF の GPS)が入った JPEG を作る道具(FR-330)。
// 写真のファイルは、リポジトリに置かず、テストの中で作る。

// 横に寝かせて記録し、「右に回して見る」という向きの情報(Orientation 6)を付ける。スマートフォンを縦に持って撮った写真と同じ形である。
export async function createPhotoWithLocation(
  page: Page,
  options: { width: number; height: number; color: string },
): Promise<Buffer> {
  const base64 = await page.evaluate(({ width, height, color }) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d")!;
    context.fillStyle = color;
    context.fillRect(0, 0, width, height);
    return canvas.toDataURL("image/jpeg", 0.9).split(",")[1];
  }, options);
  const jpeg = Buffer.from(base64, "base64");
  // JPEG の始まり(SOI の2バイト)のすぐ後ろに、EXIF を入れる。
  return Buffer.concat([jpeg.subarray(0, 2), exifSegment(), jpeg.subarray(2)]);
}

// EXIF(APP1)。向き(6)と、北緯34度50分10秒を持つ。
function exifSegment(): Buffer {
  const tiff = Buffer.alloc(92);
  tiff.write("II*\0", 0, "latin1");
  tiff.writeUInt32LE(8, 4);
  // IFD0: 向き(0x0112)と、GPS の表の場所(0x8825)
  tiff.writeUInt16LE(2, 8);
  writeEntry(tiff, 10, 0x0112, 3, 1, 6);
  writeEntry(tiff, 22, 0x8825, 4, 1, 38);
  // GPS の表: 北緯か南緯か(1)と、緯度(2)
  tiff.writeUInt16LE(2, 38);
  writeEntry(tiff, 40, 1, 2, 2, 0x4e);
  writeEntry(tiff, 52, 2, 5, 3, 68);
  [34, 50, 10].forEach((value, index) => {
    tiff.writeUInt32LE(value, 68 + index * 8);
    tiff.writeUInt32LE(1, 72 + index * 8);
  });
  const body = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]);
  const header = Buffer.from([0xff, 0xe1, 0, 0]);
  header.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([header, body]);
}

function writeEntry(
  buffer: Buffer,
  offset: number,
  tag: number,
  type: number,
  count: number,
  value: number,
) {
  buffer.writeUInt16LE(tag, offset);
  buffer.writeUInt16LE(type, offset + 2);
  buffer.writeUInt32LE(count, offset + 4);
  buffer.writeUInt32LE(value, offset + 8);
}

// JPEG の大きさ(幅と高さ)を読む。大きさは、SOF0 か SOF2 の区切りにある。
export function readJpegSize(jpeg: Buffer): { width: number; height: number } {
  let offset = 2;
  while (offset < jpeg.length) {
    const marker = jpeg[offset + 1];
    if (marker === 0xc0 || marker === 0xc2) {
      return {
        height: jpeg.readUInt16BE(offset + 5),
        width: jpeg.readUInt16BE(offset + 7),
      };
    }
    offset += 2 + jpeg.readUInt16BE(offset + 2);
  }
  throw new Error("JPEG の大きさを読めません");
}
