// 管理者の画面で、どの森びとかを示すときの、名前とメールアドレス(Issue #497)。
// 商品管理、森びと管理、森びとの操作の前のページで、同じ決まりにする。
// 名前は、表示名で、ないときは、特定商取引法に基づく表記の氏名(名称)である(@/modules/producer の producerNameForAdmin)。
// どちらもないときは、名前がまだないことを示す。

export function producerNameText(name: string | null): string {
  return name ?? "(表示名は、まだありません)";
}

// メールアドレスがないのは、会員のアカウントが消えたとき(退会)である。
export function producerEmailText(email: string | null): string {
  return email ?? "メールアドレスなし(退会した会員)";
}

// 操作の前のページに示す、相手の森びと。
export function ProducerIdentity({
  name,
  email,
}: {
  name: string | null;
  email: string | null;
}) {
  return (
    <dl className="mt-6 space-y-3">
      <div>
        <dt className="text-note text-text-muted">森びと</dt>
        <dd className="break-words">{producerNameText(name)}</dd>
      </div>
      <div>
        <dt className="text-note text-text-muted">森びとのメールアドレス</dt>
        <dd className="break-all">{producerEmailText(email)}</dd>
      </div>
    </dl>
  );
}
