// 商品の写真の決まり(FR-328、FR-330)。画面(ブラウザー)とサーバーの両方が読むため、ほかのファイルから分ける。
// 置き場所の名前、大きさ、形式は、データベースの決まり(storage.buckets の product-photos)と同じにする。
export const PRODUCT_PHOTO_BUCKET = "product-photos";
// 選べる写真1枚の大きさの上限(10MB)。
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
// 送る写真の、長い辺の上限(px)。画面でいちばん大きく示すときの幅(パソコンの幅の、画面の細かさ2倍)に足りる大きさにする。
export const PHOTO_MAX_EDGE = 2048;
