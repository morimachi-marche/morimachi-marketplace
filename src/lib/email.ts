// メールアドレスを整え、形を確かめる道具。サーバーの処理と、ブラウザーの部品(入力欄の誤りの表示)で、同じ決まりを使う。

// メールアドレスの長さの上限(RFC 5321)。
export const EMAIL_MAX_LENGTH = 254;

// メールアドレスは、前後の空白を除き、小文字にそろえて使う(データベースの関数 account_find_registration_target と同じ)。
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

// メールアドレスの形を確かめる。正規化したもの(normalizeEmail)を渡す。
// 形の確かめは、明らかな誤りを除くだけにする。本人のメールアドレスかどうかは、メールのリンクで確かめる(FR-140、FR-149)。
export function isValidEmail(email: string): boolean {
  return (
    email.length <= EMAIL_MAX_LENGTH && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
}
