// メールの文面(基本設計書の SYS-040)。日本語で書き、「入れる中身」とサイトのページへのリンクのほかは入れない(IF-055)。
// 送り直しでも同じ中身になるように、日時など、送るたびに変わる値は入れない(IF-105)。

export type Mail = { to: string; subject: string; text: string };

const siteName = "森町マルシェ";

// 登録の確認(IF-084)。
export function registrationConfirmationMail(
  to: string,
  confirmUrl: string,
): Mail {
  return {
    to,
    subject: `【${siteName}】会員の登録の確認`,
    text: [
      `${siteName}の会員の登録のお申し込みを受け付けました。`,
      "",
      "次のリンクを開き、表示されたページで「登録を完了する」を押すと、登録が完了します。",
      "リンクの期限は、お申し込みから1時間です。",
      "",
      confirmUrl,
      "",
      "期限を過ぎたときは、もう一度お申し込みください。",
      "このメールに心当たりがない場合は、何もせずに削除してください。「登録を完了する」を押さなければ、登録されません。",
    ].join("\n"),
  };
}

// パスワードの再設定(IF-087)。
export function passwordResetMail(to: string, resetUrl: string): Mail {
  return {
    to,
    subject: `【${siteName}】パスワードの再設定`,
    text: [
      `${siteName}のパスワードの再設定のお申し込みを受け付けました。`,
      "",
      "次のリンクを開き、表示されたページで新しいパスワードを決めてください。",
      "リンクの期限は、お申し込みから1時間です。リンクは一度だけ使えます。",
      "",
      resetUrl,
      "",
      "期限を過ぎたときは、ログインのページから、もう一度お申し込みください。",
      "このメールに心当たりがない場合は、何もせずに削除してください。パスワードは変わりません。",
    ].join("\n"),
  };
}

// 会員に登録できない知らせ(IF-085)。管理者のアカウントのメールアドレスで、会員の登録が申し込まれたときに送る(FR-143)。
// 管理者のアカウントは、会員のアカウントとは別のメールアドレスで作る(要件定義書の「アカウントと役割」)。
export function memberRegistrationRefusedMail(to: string): Mail {
  return {
    to,
    subject: `【${siteName}】会員の登録のお申し込みについて`,
    text: [
      `このメールアドレスは、${siteName}の管理者のアカウントに使われているため、会員に登録できません。`,
      "会員に登録するときは、別のメールアドレスでお申し込みください。",
      "",
      "管理者のアカウントは、そのまま使えます。",
      "",
      "このメールに心当たりがない場合は、何もせずに削除してください。",
    ].join("\n"),
  };
}

// 2段階認証の手段を登録するためのリンク(IF-088)。手段を1つも登録していない人のパスワードを確かめたときに送る(FR-248)。
// ログインした覚えがなければ、リンクを開かずにパスワードを再設定することを書く(FR-252)。
export function secondFactorEnrollmentMail(
  to: string,
  enrollUrl: string,
): Mail {
  return {
    to,
    subject: `【${siteName}】2段階認証の手段の登録`,
    text: [
      `${siteName}へのログインで、パスワードが確かめられました。`,
      "このアカウントは、ログインに2段階認証が必要です。次のリンクを開き、認証アプリを登録してください。",
      "リンクの期限は、ログインから1時間です。",
      "",
      enrollUrl,
      "",
      "ログインした覚えがない場合は、このリンクを開かずに、ログインのページから、すぐにパスワードを再設定してください。",
      "パスワードが、ほかの人に知られているおそれがあります。",
    ].join("\n"),
  };
}

// 2段階認証の手段の登録の知らせ(IF-089)。手段が登録されたときに、本人に送る(FR-228)。
export function secondFactorRegisteredMail(to: string): Mail {
  return {
    to,
    subject: `【${siteName}】2段階認証の手段が登録されました`,
    text: [
      `${siteName}のアカウントに、2段階認証の手段(認証アプリ)が登録されました。`,
      "",
      "登録した覚えがない場合は、ログインのページから、すぐにパスワードを再設定してください。",
      "パスワードが、ほかの人に知られているおそれがあります。",
      "再設定のあとは、ログインして、2段階認証の手段の画面で、登録した覚えのない手段を消してください。",
      "再設定のあとも2段階認証のコードでログインできないときは、管理者に連絡してください。",
    ].join("\n"),
  };
}

// 2段階認証の手段の削除の知らせ(IF-089)。本人が手段を消したときに、本人に送る(FR-228)。
// 消した覚えがなければ、登録した覚えのない手段が残っているおそれがあるため、パスワードの再設定を求める。
// 残った手段が他人のものだと、本人は再設定のあともコードを出せないため、管理者に手段の登録を消してもらう(FR-234、FR-235)。
export function secondFactorRemovedMail(to: string): Mail {
  return {
    to,
    subject: `【${siteName}】2段階認証の手段が削除されました`,
    text: [
      `${siteName}のアカウントから、2段階認証の手段(認証アプリ)が1つ削除されました。`,
      "",
      "削除した覚えがない場合は、ログインのページから、すぐにパスワードを再設定してください。",
      "パスワードが、ほかの人に知られているおそれがあります。",
      "再設定のあとも2段階認証のコードでログインできないときは、管理者に連絡してください。",
    ].join("\n"),
  };
}

// 2段階認証の手段の削除の知らせ(IF-089)。管理者が、手段の登録をすべて消したときに、本人に送る(FR-228、FR-234、FR-235)。
// 消すと、その人のログインの状態はすべて終わり(FR-245)、次のログインで、手段を登録するためのリンクが届く(FR-236、FR-248)。
// 依頼した覚えがなければ、パスワードを知っている他人が、本人より先に手段を登録しようとしているおそれがあるため、
// パスワードの再設定と、管理者への連絡を求める。
export function secondFactorAllRemovedMail(to: string): Mail {
  return {
    to,
    subject: `【${siteName}】2段階認証の手段がすべて削除されました`,
    text: [
      `${siteName}の管理者が、このアカウントの2段階認証の手段(認証アプリ)の登録を、すべて削除しました。`,
      "このアカウントのログインは、すべて終了しました。",
      "",
      "次にログインすると、このメールアドレスに、2段階認証の手段を登録するためのリンクが届きます。",
      "リンクを開き、認証アプリを登録し直してください。",
      "",
      "削除を依頼した覚えがない場合は、ログインのページから、すぐにパスワードを再設定し、管理者に連絡してください。",
    ].join("\n"),
  };
}

// すでに登録されている知らせ(IF-086)。
export function alreadyRegisteredMail(to: string, loginUrl: string): Mail {
  return {
    to,
    subject: `【${siteName}】会員の登録のお申し込みについて`,
    text: [
      `このメールアドレスは、すでに${siteName}の会員に登録されています。次のページからログインしてください。`,
      "",
      loginUrl,
      "",
      "パスワードを忘れたときは、ログインのページから再設定できます。",
      "",
      "このメールに心当たりがない場合は、何もせずに削除してください。",
    ].join("\n"),
  };
}

// 生産者の招待(IF-090)。管理者が招待を送ったとき(FR-001)と、送り直したとき(FR-219)に送る。
// リンクの期限が過ぎても、開いたページから、新しいリンクを送らせられる(FR-229、FR-230)。
// 期限の起点は、リンクを作ったときである。送り直し(IF-105)でメールが遅れて届くことがあるため、メールを送ったときとは書かない。
// 本人が新しいリンクを送らせたとき(FR-229)にも同じ文面を使うため、だれが送ったかも書かない。
// メールでは、生産者を「森びと」、管理者を「森町マルシェ」と書く。招待のメールでは、初めて聞く人のために「森びと(出店する方)」と書く。
// 同意する規約は、法的な文書のため、名前を「利用規約(販売者向け)」と書く(議事録_2026_1219)。
export function producerInvitationMail(to: string, inviteUrl: string): Mail {
  return {
    to,
    subject: `【${siteName}】森びと(出店する方)としての登録のご案内`,
    text: [
      `${siteName}から、森びと(出店する方)としての登録のご案内です。`,
      "",
      "次のリンクを開き、表示されたページで、利用規約(販売者向け)に同意すると、森びととして登録されます。",
      "リンクの期限は、リンクが作られてから1時間です。リンクは一度だけ使えます。",
      "",
      inviteUrl,
      "",
      "期限を過ぎたときは、リンクを開いたページから、新しいリンクを送れます。",
      "このメールに心当たりがない場合は、何もせずに削除してください。同意しなければ、登録されません。",
    ].join("\n"),
  };
}

// Stripe の求めと、受け付けが止まった知らせ(IF-083)。Stripe が生産者に情報を求めたときと、支払いの受け付けか入金を止めたときに
// 送る(FR-260)。中身は、知らせを記録したときの状態で、送り直しでも変わらない(IF-105)。
// 生産者は Stripe のダッシュボードを使わず、情報はサイトの中で出す(FR-007、FR-010)。
export type ProducerStripeNotice = {
  paymentsEnabled: boolean;
  requirementsDue: boolean;
  // 情報を出す期限(ISO 8601)。ないときは null で、期限は書かない。
  deadline: string | null;
  payoutsEnabled: boolean;
};

const deadlineFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "long",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export function producerStripeRequirementsMail(
  to: string,
  notice: ProducerStripeNotice,
  producerUrl: string,
): Mail {
  const lines: string[] = [];
  if (notice.requirementsDue) {
    lines.push(
      `${siteName}の決済を扱う Stripe が、売上の受け取りに必要な情報の提出を求めています。`,
    );
    if (notice.deadline) {
      lines.push(
        `提出の期限は、${deadlineFormat.format(new Date(notice.deadline))}(日本時間)です。`,
      );
    }
  }
  if (!notice.paymentsEnabled) {
    lines.push(
      "Stripe が支払いの受け付けを有効にしていないため、今は、あなたの商品を注文できません。",
    );
  }
  if (!notice.payoutsEnabled) {
    lines.push("Stripe が、売上の入金を有効にしていません。");
  }
  return {
    to,
    subject: notice.requirementsDue
      ? `【${siteName}】Stripe が情報の提出を求めています`
      : `【${siteName}】Stripe の支払いの受け付けか入金が止まっています`,
    text: [
      ...lines,
      "",
      "次のページを開き、求められている情報を確かめて提出してください。ログインしていないときは、ログインを求められます。",
      "",
      producerUrl,
      "",
      "提出した情報を Stripe が確かめ終えると、支払いの受け付けと入金が有効になります。",
    ].join("\n"),
  };
}

// 生産者のページの公開の条件(FR-294)の項目。名前は、生産者の情報の画面(SCR-039)の欄の名前と同じにする。
export type PageMissingField =
  | "displayName"
  | "offerings"
  | "coverPhotoPath"
  | "profilePhotoPath"
  | "introduction";

const pageMissingFieldLabels: Record<PageMissingField, string> = {
  displayName: "表示名",
  offerings: "売っているもの",
  coverPhotoPath: "カバー画像",
  profilePhotoPath: "プロフィール画像",
  introduction: "紹介文",
};

// 生産者のページを公開停止にした通知(IF-111。FR-302)。理由は、管理者が入れた文のまま入れる。
// 公開停止にする基準は、生産者向けの利用規約にあるため、そのページへのリンクを入れる(FR-300)。
// openHidesAfter は、この公開停止を入れた、解除されていない公開停止の件数である。2以上のときは、公開停止のページに、
// 別の理由の公開停止を追加した通知にする(公開停止が、もう一度始まったと受け取られないようにするため)。
export function producerPageHiddenMail(
  to: string,
  reason: string,
  openHidesAfter: number,
  profileUrl: string,
  termsUrl: string,
): Mail {
  const added = openHidesAfter > 1;
  return {
    to,
    subject: added
      ? `【${siteName}】あなたのページの公開停止の理由を追加しました`
      : `【${siteName}】あなたのページを公開停止にしました`,
    text: [
      added
        ? `${siteName}が、公開停止になっているあなたの森びとのページに、別の理由の公開停止を追加しました。解除されていない公開停止は、${openHidesAfter}件です。すべて解除されるまで、お客さんには「準備中」と表示されます。`
        : `${siteName}が、あなたの森びとのページを公開停止にしました。今は、お客さんには「準備中」と表示されます。`,
      "商品と注文は、変わりません。",
      "",
      "理由:",
      reason,
      "",
      "公開停止の基準は、利用規約(販売者向け)をご確認ください。",
      "",
      termsUrl,
      "",
      added
        ? "ページの内容は、公開停止の間も編集できます。次のページを開いて、内容を修正してください。理由は、このページで、すべて確かめられます。ログインしていないときは、ログインを求められます。"
        : "ページの内容は、公開停止の間も編集できます。次のページを開いて、内容を修正してください。ログインしていないときは、ログインを求められます。",
      "",
      profileUrl,
      "",
      added
        ? `すべての理由について、内容を修正して保存したあと、ページの上の「修正を報告する」を押してください。${siteName}が確認して、公開停止を解除します。`
        : `内容を修正して保存したあと、ページの上の「修正を報告する」を押してください。${siteName}が確認して、公開停止を解除します。`,
    ].join("\n"),
  };
}

// 生産者のページの公開停止を解除した通知(IF-111。FR-306)。ページは、公開停止にする前の状態に戻る(FR-305)。
// 生産者が公開していなかったページは、解除しても準備中のままのため、まだ準備中であることと、公開の仕方(足りない項目があれば、
// その項目)を入れる。公開に戻ったと受け取られないようにするためである。
// openHidesAfter は、解除したあとに残っている、解除されていない公開停止の件数である。1以上のときは、ページは、
// まだ公開停止のままのため、そのことと、残りの件数を入れる。
export function producerPageUnhiddenMail(
  to: string,
  reason: string,
  pagePublished: boolean,
  missingFields: PageMissingField[],
  openHidesAfter: number,
  profileUrl: string,
): Mail {
  if (openHidesAfter > 0) {
    return {
      to,
      subject: `【${siteName}】あなたのページの公開停止を1件、解除しました`,
      text: [
        `${siteName}が、あなたの森びとのページの公開停止を1件、解除しました。`,
        `ただし、解除されていない公開停止が、まだ${openHidesAfter}件あります。あなたのページは、公開停止のままで、お客さんには「準備中」と表示されています。`,
        "",
        "解除した理由:",
        reason,
        "",
        "残っている公開停止の理由は、次のページで確かめられます。ログインしていないときは、ログインを求められます。",
        "",
        profileUrl,
      ].join("\n"),
    };
  }
  const state = pagePublished
    ? ["あなたのページは、公開に戻りました。お客さんに見えています。"]
    : [
        "ただし、あなたのページは、まだ準備中です。お客さんには見えていません。",
        missingFields.length === 0
          ? "下のページで「ページを公開する」を押すと、公開されます。"
          : `次の項目を入れて保存してから、下のページで「ページを公開する」を押すと、公開されます: ${missingFields
              .map((field) => pageMissingFieldLabels[field])
              .join("、")}`,
      ];
  return {
    to,
    subject: `【${siteName}】あなたのページの公開停止を解除しました`,
    text: [
      `${siteName}が、あなたの森びとのページの公開停止を解除しました。`,
      ...state,
      "",
      "理由:",
      reason,
      "",
      "ページの内容は、次のページで確かめられます。ログインしていないときは、ログインを求められます。",
      "",
      profileUrl,
    ].join("\n"),
  };
}

// 管理者が、商品について気づいた点を伝える通知。内容は、管理者が入れた文のまま入れる。
// 商品は公開のままで、修正するかどうかは、生産者が決める。そのことを、内容のすぐあとに書く(修正を求める通知と受け取られないため)。
// 商品の名前は、伝えたときの名前である(送り直しでも同じ文面にするため。IF-105)。
export function productAdminNoteMail(
  to: string,
  productName: string,
  body: string,
  productUrl: string,
): Mail {
  return {
    to,
    subject: `【${siteName}】商品「${productName}」について、気づいた点をお伝えします`,
    text: [
      `${siteName}が、あなたの商品「${productName}」のページを見て、気づいた点をお伝えします。商品は、公開されたままです。`,
      "",
      "気づいた点:",
      body,
      "",
      "修正するかどうかは、あなたが決めてください。",
      "",
      "修正するときは、次のページを開いて、商品を編集してください。ログインしていないときは、ログインを求められます。",
      "",
      productUrl,
    ].join("\n"),
  };
}

// お客さんから、商品についての報告が届いたことを、生産者に伝える通知(Issue #465)。内容は、報告した会員が入れた文のまま入れる。
// だれが報告したかは入れない。商品の名前は、報告したときの名前である(送り直しでも同じ文面にするため。IF-105)。
export function productReportMail(
  to: string,
  report: {
    productName: string;
    kindLabel: string;
    body: string;
    answerDue: string;
  },
  reportUrl: string,
): Mail {
  return {
    to,
    subject: `【${siteName}】商品「${report.productName}」について、お客さんから報告が届きました`,
    text: [
      `お客さんから、あなたの商品「${report.productName}」について、報告が届きました。`,
      "",
      `報告の種類: ${report.kindLabel}`,
      `答える期限: ${report.answerDue}`,
      "",
      "報告の内容:",
      report.body,
      "",
      "次のページを開いて、内容を確かめ、「対応しました」か「問題ありません」で答えてください。ログインしていないときは、ログインを求められます。",
      "",
      reportUrl,
      "",
      `あなたの答えは、お客さんには届きません。安全に関わる報告と、期限までに答えのない報告は、${siteName}が確認します。`,
    ].join("\n"),
  };
}

// 管理者が、商品の公開停止の1件について、修正が済んでいないことを伝える通知(IF-113。FR-354)。
// 生産者が修正を報告したあと、管理者が確認して、まだ解除できないときに送る。公開停止は、解除していない。
// 公開停止は、同時に複数あることがあるため、どの公開停止についてかが分かるように、その理由を入れる。
// 理由と内容は、管理者が入れた文のまま入れる。商品の名前は、伝えたときの名前である(送り直しでも同じ文面にするため。IF-105)。
export function productHideUnresolvedMail(
  to: string,
  productName: string,
  reason: string,
  body: string,
  productUrl: string,
): Mail {
  return {
    to,
    subject: `【${siteName}】商品「${productName}」の修正が、まだ済んでいません`,
    text: [
      `${siteName}が、あなたの商品「${productName}」の修正の報告を確認しました。次の公開停止は、修正がまだ済んでいないため、解除していません。`,
      "",
      "公開停止の理由:",
      reason,
      "",
      "まだ済んでいない点:",
      body,
      "",
      "次のページを開いて、商品を修正して保存したあと、ページの上の「修正を報告する」を押してください。ログインしていないときは、ログインを求められます。",
      "",
      productUrl,
    ].join("\n"),
  };
}

// 管理者が、生産者のページの公開停止の1件について、修正が済んでいないことを伝える通知(IF-113。FR-356)。
// 上の productHideUnresolvedMail と同じ作りである。
export function producerPageHideUnresolvedMail(
  to: string,
  reason: string,
  body: string,
  profileUrl: string,
): Mail {
  return {
    to,
    subject: `【${siteName}】あなたのページの修正が、まだ済んでいません`,
    text: [
      `${siteName}が、あなたのページの修正の報告を確認しました。次の公開停止は、修正がまだ済んでいないため、解除していません。`,
      "",
      "公開停止の理由:",
      reason,
      "",
      "まだ済んでいない点:",
      body,
      "",
      "次のページを開いて、内容を修正して保存したあと、ページの上の「修正を報告する」を押してください。ログインしていないときは、ログインを求められます。",
      "",
      profileUrl,
    ].join("\n"),
  };
}

// 商品を公開停止にした通知(IF-082。FR-180)。理由は、管理者が入れた文のまま入れる。
// 公開停止にする基準は、生産者向けの利用規約にあるため、そのページへのリンクを入れる(FR-177)。
// 商品の名前は、公開停止にしたときの名前である(送り直しでも同じ文面にするため。IF-105)。
// openHidesAfter は、この公開停止を入れた、解除されていない公開停止の件数である。2以上のときは、公開停止の商品に、
// 別の理由の公開停止を追加した通知にする(公開停止が、もう一度始まったと受け取られないようにするため)。
export function productHiddenMail(
  to: string,
  productName: string,
  reason: string,
  openHidesAfter: number,
  productUrl: string,
  termsUrl: string,
): Mail {
  const added = openHidesAfter > 1;
  return {
    to,
    subject: added
      ? `【${siteName}】商品「${productName}」の公開停止の理由を追加しました`
      : `【${siteName}】商品「${productName}」を公開停止にしました`,
    text: [
      added
        ? `${siteName}が、公開停止になっているあなたの商品「${productName}」に、別の理由の公開停止を追加しました。解除されていない公開停止は、${openHidesAfter}件です。すべて解除されるまで、お客さんには表示されず、新しい注文は受け付けません。`
        : `${siteName}が、あなたの商品「${productName}」を公開停止にしました。今は、お客さんには表示されず、新しい注文は受け付けません。`,
      "すでに受けた注文は、変わりません。発送などの対応は、これまでどおり行ってください。",
      "",
      "理由:",
      reason,
      "",
      "公開停止の基準は、利用規約(販売者向け)をご確認ください。",
      "",
      termsUrl,
      "",
      added
        ? "商品は、公開停止の間も編集できます。次のページを開いて、内容を修正してください。理由は、このページで、すべて確かめられます。ログインしていないときは、ログインを求められます。"
        : "商品は、公開停止の間も編集できます。次のページを開いて、内容を修正してください。ログインしていないときは、ログインを求められます。",
      "",
      productUrl,
      "",
      added
        ? `すべての理由について、内容を修正して保存したあと、ページの上の「修正を報告する」を押してください。${siteName}が確認して、公開停止を解除します。`
        : `内容を修正して保存したあと、ページの上の「修正を報告する」を押してください。${siteName}が確認して、公開停止を解除します。`,
    ].join("\n"),
  };
}

// 商品の公開停止を解除した通知(IF-082。FR-224)。森びとが非公開にしている商品と、販売を止めた商品は、解除しても、
// お客さんが買える状態には戻らない(FR-183)。そのことと、戻し方を入れる。販売に戻ったと受け取られないようにするためである。
// state.openHidesAfter は、解除したあとに残っている、解除されていない公開停止の件数である。1以上のときは、商品は、
// まだ公開停止のままのため、そのことと、残りの件数を入れる。
export function productUnhiddenMail(
  to: string,
  productName: string,
  reason: string,
  state: { archived: boolean; salesStopped: boolean; openHidesAfter: number },
  productUrl: string,
): Mail {
  if (state.openHidesAfter > 0) {
    return {
      to,
      subject: `【${siteName}】商品「${productName}」の公開停止を1件、解除しました`,
      text: [
        `${siteName}が、あなたの商品「${productName}」の公開停止を1件、解除しました。`,
        `ただし、解除されていない公開停止が、まだ${state.openHidesAfter}件あります。商品は、公開停止のままで、お客さんには表示されていません。`,
        "",
        "解除した理由:",
        reason,
        "",
        "残っている公開停止の理由は、次のページで確かめられます。ログインしていないときは、ログインを求められます。",
        "",
        productUrl,
      ].join("\n"),
    };
  }
  const stateText = state.archived
    ? "ただし、この商品は非公開のため、お客さんには表示されていません。販売するときは、商品の一覧の「非公開」のタブで「公開する」を押してください。"
    : state.salesStopped
      ? "商品は、お客さんに表示されています。ただし、販売停止中のため、注文は受け付けていません。販売するときは、商品の一覧で「販売を再開する」を押してください。"
      : "商品は、お客さんに表示されています。";
  return {
    to,
    subject: `【${siteName}】商品「${productName}」の公開停止を解除しました`,
    text: [
      `${siteName}が、あなたの商品「${productName}」の公開停止を解除しました。`,
      stateText,
      "",
      "理由:",
      reason,
      "",
      "商品の内容は、次のページで確かめられます。ログインしていないときは、ログインを求められます。",
      "",
      productUrl,
    ].join("\n"),
  };
}
