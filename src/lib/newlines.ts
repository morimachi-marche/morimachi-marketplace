// 改行を LF(\n)にそろえる。
// 複数行の入力欄(textarea)の改行は、画面の上では LF だが、フォームを送るときに、ブラウザーが CRLF(\r\n)に変える。
// そろえないと、画面の値と送った値が違うと判断したり、1つの改行を2文字と数えたりする。
export function normalizeNewlines(value: string): string {
  return value.replace(/\r\n?/g, "\n");
}
