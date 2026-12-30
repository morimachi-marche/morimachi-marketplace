import { describe, expect, it } from "vitest";

import {
  producerInvitationMail,
  producerPageHiddenMail,
  producerPageHideUnresolvedMail,
  producerPageUnhiddenMail,
  producerStripeRequirementsMail,
  productAdminNoteMail,
  productHiddenMail,
  productHideUnresolvedMail,
  productReportMail,
  productUnhiddenMail,
  secondFactorAllRemovedMail,
  secondFactorRemovedMail,
} from "./templates";

// Stripe の求めと、受け付けが止まった知らせ(IF-083)の文面。中身は、知らせを記録したときの状態である(IF-105)。
describe("producerStripeRequirementsMail", () => {
  const producerUrl = "https://example.com/producer";

  it("作った直後のアカウント(求めがあり、期限がなく、支払いの受け付けも入金も有効でない)では、提出を求め、注文できないことと、入金が有効でないことを書き、期限は書かない", () => {
    const mail = producerStripeRequirementsMail(
      "p@example.com",
      {
        paymentsEnabled: false,
        requirementsDue: true,
        deadline: null,
        payoutsEnabled: false,
      },
      producerUrl,
    );

    expect(mail.to).toBe("p@example.com");
    expect(mail.subject).toContain("情報の提出を求めています");
    expect(mail.text).toContain("注文できません");
    expect(mail.text).toContain("入金を有効にしていません");
    expect(mail.text).not.toContain("期限");
    // リンクは、生産者の画面の入口を指す(ログインのページではない)。
    expect(mail.text).toContain(producerUrl);
  });

  it("期限があるときは、日本時間で期限を書く(FR-260)", () => {
    const mail = producerStripeRequirementsMail(
      "p@example.com",
      {
        paymentsEnabled: true,
        requirementsDue: true,
        deadline: "2027-01-19T15:00:00.000Z",
        payoutsEnabled: true,
      },
      producerUrl,
    );

    expect(mail.text).toContain("2027年1月20日 0:00(日本時間)");
    expect(mail.text).not.toContain("注文できません");
  });

  it("求めがなく、入金だけが止まったときは、入金が止まったことを件名と本文に書く", () => {
    const mail = producerStripeRequirementsMail(
      "p@example.com",
      {
        paymentsEnabled: true,
        requirementsDue: false,
        deadline: null,
        payoutsEnabled: false,
      },
      producerUrl,
    );

    expect(mail.subject).toContain("止まっています");
    expect(mail.text).toContain("入金を有効にしていません");
    expect(mail.text).not.toContain("提出を求めています");
  });
});

// 2段階認証の手段の削除の知らせ(IF-089)の文面。本人が1つ消したときと、管理者がすべて消したときで、文面を分ける(FR-228)。
describe("secondFactorAllRemovedMail", () => {
  it("管理者がすべて消したこと、ログインがすべて終わったこと、次のログインで登録し直すこと、覚えがないときの対応を書く(FR-228、FR-234)", () => {
    const mail = secondFactorAllRemovedMail("p@example.com");

    expect(mail.to).toBe("p@example.com");
    expect(mail.subject).toContain("すべて削除されました");
    expect(mail.text).toContain("管理者が");
    expect(mail.text).toContain("すべて削除しました");
    expect(mail.text).toContain("ログインは、すべて終了しました");
    expect(mail.text).toContain("登録し直してください");
    expect(mail.text).toContain(
      "パスワードを再設定し、管理者に連絡してください",
    );
  });

  it("本人が1つ消したときの文面とは、件名と本文が違う", () => {
    const all = secondFactorAllRemovedMail("p@example.com");
    const one = secondFactorRemovedMail("p@example.com");

    expect(all.subject).not.toBe(one.subject);
    expect(one.text).toContain("1つ削除されました");
    expect(all.text).not.toContain("1つ削除されました");
  });
});

// 森びとの招待(IF-090)の文面。メールでは、生産者を「森びと」と書き、同意する規約は法的な名前で書く(議事録_2026_1219)。
describe("producerInvitationMail", () => {
  it("森びと(出店する方)としての登録の案内で、同意する規約を「利用規約(販売者向け)」と書き、リンクを入れる", () => {
    const inviteUrl = "https://example.com/producer-invitation#token";
    const mail = producerInvitationMail("p@example.com", inviteUrl);

    expect(mail.to).toBe("p@example.com");
    expect(mail.subject).toContain("森びと(出店する方)としての登録のご案内");
    expect(mail.text).toContain("利用規約(販売者向け)に同意すると");
    expect(mail.text).toContain(inviteUrl);
    expect(mail.subject).not.toContain("生産者");
    expect(mail.text).not.toContain("生産者");
  });
});

// 生産者のページの公開停止と、解除した通知(IF-111)の文面。理由と足りない項目は、公開停止の記録に残した値である(IF-105)。
describe("producerPageHiddenMail", () => {
  const profileUrl = "https://example.com/producer/profile";

  it("公開停止にしたこと、理由、商品と注文は変わらないこと、編集できること、生産者の情報の画面へのリンクを書く(FR-302、FR-303)", () => {
    const mail = producerPageHiddenMail(
      "p@example.com",
      "カバー画像に、ほかの店の写真が使われています。\n差し替えてください。",
      1,
      profileUrl,
      "https://example.com/producer-terms",
    );

    expect(mail.to).toBe("p@example.com");
    expect(mail.subject).toBe(
      "【森町マルシェ】あなたのページを公開停止にしました",
    );
    expect(mail.text).toContain(
      "理由:\nカバー画像に、ほかの店の写真が使われています。\n差し替えてください。",
    );
    expect(mail.text).toContain("商品と注文は、変わりません。");
    // 公開停止の基準は、生産者向けの利用規約にある(FR-302)。
    expect(mail.text).toContain(
      "公開停止の基準は、利用規約(販売者向け)をご確認ください。\n\nhttps://example.com/producer-terms",
    );
    expect(mail.text).toContain("公開停止の間も編集できます");
    // 修正したあとに、報告しないと、管理者に伝わらない(Issue #478)。
    expect(mail.text).toContain(
      "内容を修正して保存したあと、ページの上の「修正を報告する」を押してください。",
    );
    expect(mail.text).toContain(profileUrl);
    expect(mail.text).not.toContain("追加");
  });

  it("公開停止のページに、公開停止を追加したとき(解除されていない公開停止が2件以上)は、追加であることと、件数、すべての理由について修正することを書く(Issue #492)", () => {
    const mail = producerPageHiddenMail(
      "p@example.com",
      "紹介文に、ほかの店の説明が入っています。",
      2,
      profileUrl,
      "https://example.com/producer-terms",
    );

    expect(mail.subject).toBe(
      "【森町マルシェ】あなたのページの公開停止の理由を追加しました",
    );
    expect(mail.text).toContain("別の理由の公開停止を追加しました");
    expect(mail.text).toContain("解除されていない公開停止は、2件です。");
    expect(mail.text).toContain(
      "理由:\n紹介文に、ほかの店の説明が入っています。",
    );
    expect(mail.text).toContain(
      "すべての理由について、内容を修正して保存したあと、ページの上の「修正を報告する」を押してください。",
    );
    // もう一度、公開停止が始まったと受け取られないようにする。
    expect(mail.text).not.toContain("ページを公開停止にしました。");
    expect(mail.text).toContain(profileUrl);
  });
});

describe("producerPageUnhiddenMail", () => {
  const profileUrl = "https://example.com/producer/profile";

  it("森びとが公開していたページは、公開に戻ったことと、理由を書く", () => {
    const mail = producerPageUnhiddenMail(
      "p@example.com",
      "修正を確認しました。",
      true,
      [],
      0,
      profileUrl,
    );

    expect(mail.subject).toBe(
      "【森町マルシェ】あなたのページの公開停止を解除しました",
    );
    expect(mail.text).toContain("公開に戻りました");
    expect(mail.text).toContain("理由:\n修正を確認しました。");
    expect(mail.text).not.toContain("準備中");
    expect(mail.text).toContain(profileUrl);
  });

  it("森びとが公開していなかったページは、項目がそろっていても、まだ準備中であることと、公開の仕方を書く", () => {
    const mail = producerPageUnhiddenMail(
      "p@example.com",
      "修正を確認しました。",
      false,
      [],
      0,
      profileUrl,
    );

    expect(mail.text).toContain("まだ準備中です");
    expect(mail.text).toContain(
      "下のページで「ページを公開する」を押すと、公開されます。",
    );
    expect(mail.text).not.toContain("公開に戻りました");
    expect(mail.text).not.toContain("次の項目");
  });

  it("森びとが公開していなかったページで、足りない項目があるときは、その項目を、画面の欄の名前で書く", () => {
    const mail = producerPageUnhiddenMail(
      "p@example.com",
      "修正を確認しました。",
      false,
      [
        "displayName",
        "offerings",
        "coverPhotoPath",
        "profilePhotoPath",
        "introduction",
      ],
      0,
      profileUrl,
    );

    expect(mail.text).toContain("まだ準備中です");
    expect(mail.text).toContain(
      "次の項目を入れて保存してから、下のページで「ページを公開する」を押すと、公開されます: 表示名、売っているもの、カバー画像、プロフィール画像、紹介文",
    );
    expect(mail.text).not.toContain("公開に戻りました");
  });

  it("解除したあとに、ほかの公開停止が残っているときは、1件を解除したことと、残りの件数、公開停止のままであることを書き、公開に戻ったとは書かない(Issue #492)", () => {
    const mail = producerPageUnhiddenMail(
      "p@example.com",
      "修正を確認しました。",
      true,
      [],
      2,
      profileUrl,
    );

    expect(mail.subject).toBe(
      "【森町マルシェ】あなたのページの公開停止を1件、解除しました",
    );
    expect(mail.text).toContain("公開停止を1件、解除しました。");
    expect(mail.text).toContain(
      "解除されていない公開停止が、まだ2件あります。あなたのページは、公開停止のままで",
    );
    expect(mail.text).toContain("解除した理由:\n修正を確認しました。");
    expect(mail.text).not.toContain("公開に戻りました");
    expect(mail.text).not.toContain("ページを公開する");
    expect(mail.text).toContain(profileUrl);
  });
});

// 商品の公開停止と、解除した通知(IF-082)の文面。商品の名前、理由、解除したときの商品の状態は、公開停止の記録に残した値である(IF-105)。
describe("productAdminNoteMail", () => {
  it("商品の名前、気づいた点の内容、公開のままであること、修正するかどうかは森びとが決めること、商品の更新の画面へのリンクを書く", () => {
    const productUrl = "https://example.com/producer/products/p1";
    const mail = productAdminNoteMail(
      "p@example.com",
      "平飼い たまご 10個",
      "内容量が、名前と説明で違います。\nご確認ください。",
      productUrl,
    );

    expect(mail.to).toBe("p@example.com");
    expect(mail.subject).toBe(
      "【森町マルシェ】商品「平飼い たまご 10個」について、気づいた点をお伝えします",
    );
    expect(mail.text).toContain("商品は、公開されたままです。");
    // 内容のすぐあとに、修正するかどうかは森びとが決めることを書く(修正を求める通知と受け取られないため)。
    expect(mail.text).toContain(
      "気づいた点:\n内容量が、名前と説明で違います。\nご確認ください。\n\n修正するかどうかは、あなたが決めてください。",
    );
    expect(mail.text).toContain(productUrl);
    expect(mail.text).not.toContain("公開停止");
  });
});

// 商品の報告が届いたことを伝える通知(IF-114)の文面。商品の名前と内容は、報告の記録に残した値である(IF-105)。
describe("productReportMail", () => {
  it("商品の名前、種類、答える期限、内容、答えるページへのリンク、答えがお客さんに届かないことを書く", () => {
    const reportUrl = "https://example.com/producer/reports/r1";
    const mail = productReportMail(
      "p@example.com",
      {
        productName: "平飼い たまご 10個",
        kindLabel: "表示の誤り",
        body: "内容量が、名前と説明で違います。\n2行目",
        answerDue: "1月2日 23:59",
      },
      reportUrl,
    );

    expect(mail.to).toBe("p@example.com");
    expect(mail.subject).toBe(
      "【森町マルシェ】商品「平飼い たまご 10個」について、お客さんから報告が届きました",
    );
    expect(mail.text).toContain("報告の種類: 表示の誤り");
    expect(mail.text).toContain("答える期限: 1月2日 23:59");
    expect(mail.text).toContain(
      "報告の内容:\n内容量が、名前と説明で違います。\n2行目\n",
    );
    expect(mail.text).toContain(reportUrl);
    expect(mail.text).toContain("あなたの答えは、お客さんには届きません。");
  });
});

// 修正が済んでいないことを伝える通知(IF-113)の文面。理由と内容は、記録に残した値である(IF-105)。
describe("productHideUnresolvedMail と producerPageHideUnresolvedMail", () => {
  it("商品の名前、どの公開停止についてか(理由)、まだ済んでいない点、解除していないこと、報告のしかた、商品の更新の画面へのリンクを書く(FR-354)", () => {
    const productUrl = "https://example.com/producer/products/p1";
    const mail = productHideUnresolvedMail(
      "p@example.com",
      "平飼い たまご 10個",
      "写真が、ほかのサイトの写真と同じです。",
      "2枚目の写真が、\nまだ前のままです。",
      productUrl,
    );

    expect(mail.to).toBe("p@example.com");
    expect(mail.subject).toBe(
      "【森町マルシェ】商品「平飼い たまご 10個」の修正が、まだ済んでいません",
    );
    expect(mail.text).toContain("解除していません。");
    expect(mail.text).toContain(
      "公開停止の理由:\n写真が、ほかのサイトの写真と同じです。\n\nまだ済んでいない点:\n2枚目の写真が、\nまだ前のままです。",
    );
    // 保存と報告のボタンは、分かれている。保存しただけでは、報告にならない。
    expect(mail.text).toContain("保存したあと、ページの上の「修正を報告する」");
    expect(mail.text).toContain(productUrl);
  });

  it("森びとのページでは、理由、まだ済んでいない点、保存したあとに報告すること、森びとの情報の画面へのリンクを書く(FR-356)", () => {
    const profileUrl = "https://example.com/producer/profile";
    const mail = producerPageHideUnresolvedMail(
      "p@example.com",
      "紹介文に、ほかの店を悪く言う文があります。",
      "2行目が、まだ前のままです。",
      profileUrl,
    );

    expect(mail.to).toBe("p@example.com");
    expect(mail.subject).toBe(
      "【森町マルシェ】あなたのページの修正が、まだ済んでいません",
    );
    expect(mail.text).toContain("解除していません。");
    expect(mail.text).toContain(
      "公開停止の理由:\n紹介文に、ほかの店を悪く言う文があります。\n\nまだ済んでいない点:\n2行目が、まだ前のままです。",
    );
    // 商品と同じく、保存と報告のボタンは、分かれている。
    expect(mail.text).toContain("保存したあと、ページの上の「修正を報告する」");
    expect(mail.text).toContain(profileUrl);
  });
});

describe("productHiddenMail", () => {
  const productUrl = "https://example.com/producer/products/p1";

  it("公開停止にした商品の名前、理由、すでに受けた注文は変わらないこと、編集できること、商品の更新の画面へのリンクを書く(FR-180、FR-181、FR-182)", () => {
    const mail = productHiddenMail(
      "p@example.com",
      "おにぎりの詰め合わせ",
      "アレルギーの表示がありません。\n原材料を書いてください。",
      1,
      productUrl,
      "https://example.com/producer-terms",
    );

    expect(mail.to).toBe("p@example.com");
    expect(mail.subject).toBe(
      "【森町マルシェ】商品「おにぎりの詰め合わせ」を公開停止にしました",
    );
    expect(mail.text).toContain("新しい注文は受け付けません");
    expect(mail.text).toContain("すでに受けた注文は、変わりません。");
    expect(mail.text).toContain(
      "理由:\nアレルギーの表示がありません。\n原材料を書いてください。",
    );
    // 公開停止の基準は、生産者向けの利用規約にある(FR-180)。
    expect(mail.text).toContain(
      "公開停止の基準は、利用規約(販売者向け)をご確認ください。\n\nhttps://example.com/producer-terms",
    );
    expect(mail.text).toContain("公開停止の間も編集できます");
    // 修正したあとに、報告しないと、管理者に伝わらない(Issue #478)。
    expect(mail.text).toContain(
      "内容を修正して保存したあと、ページの上の「修正を報告する」を押してください。",
    );
    expect(mail.text).toContain(productUrl);
    expect(mail.text).not.toContain("追加");
  });

  it("公開停止の商品に、公開停止を追加したとき(解除されていない公開停止が2件以上)は、追加であることと、件数、すべての理由について修正することを書く(Issue #492)", () => {
    const mail = productHiddenMail(
      "p@example.com",
      "おにぎりの詰め合わせ",
      "3枚目の写真に、別の商品が写っています。",
      3,
      productUrl,
      "https://example.com/producer-terms",
    );

    expect(mail.subject).toBe(
      "【森町マルシェ】商品「おにぎりの詰め合わせ」の公開停止の理由を追加しました",
    );
    expect(mail.text).toContain("別の理由の公開停止を追加しました");
    expect(mail.text).toContain("解除されていない公開停止は、3件です。");
    expect(mail.text).toContain(
      "理由:\n3枚目の写真に、別の商品が写っています。",
    );
    expect(mail.text).toContain(
      "すべての理由について、内容を修正して保存したあと、ページの上の「修正を報告する」を押してください。",
    );
    // もう一度、公開停止が始まったと受け取られないようにする。
    expect(mail.text).not.toContain("を公開停止にしました。");
    expect(mail.text).toContain(productUrl);
  });
});

describe("productUnhiddenMail", () => {
  const productUrl = "https://example.com/producer/products/p1";
  const mailFor = (state: {
    archived: boolean;
    salesStopped: boolean;
    openHidesAfter?: number;
  }) =>
    productUnhiddenMail(
      "p@example.com",
      "おにぎりの詰め合わせ",
      "修正を確認しました。",
      { openHidesAfter: 0, ...state },
      productUrl,
    );

  it("解除したあとに、ほかの公開停止が残っているときは、1件を解除したことと、残りの件数、公開停止のままであることを書き、表示されているとは書かない(Issue #492)", () => {
    const mail = mailFor({
      archived: false,
      salesStopped: false,
      openHidesAfter: 1,
    });

    expect(mail.subject).toBe(
      "【森町マルシェ】商品「おにぎりの詰め合わせ」の公開停止を1件、解除しました",
    );
    expect(mail.text).toContain("公開停止を1件、解除しました。");
    expect(mail.text).toContain(
      "解除されていない公開停止が、まだ1件あります。商品は、公開停止のままで、お客さんには表示されていません。",
    );
    expect(mail.text).toContain("解除した理由:\n修正を確認しました。");
    expect(mail.text).not.toContain("商品は、お客さんに表示されています。");
    expect(mail.text).toContain(productUrl);
  });

  it("販売中の商品は、お客さんに表示されていることと、理由を書く(FR-224)", () => {
    const mail = mailFor({ archived: false, salesStopped: false });

    expect(mail.to).toBe("p@example.com");
    expect(mail.subject).toBe(
      "【森町マルシェ】商品「おにぎりの詰め合わせ」の公開停止を解除しました",
    );
    // 注文を受け付けているかは、森びとの状態でも変わるため、書かない。
    expect(mail.text).toContain("商品は、お客さんに表示されています。");
    expect(mail.text).not.toContain("ただし");
    expect(mail.text).not.toContain("注文を受け付けています");
    expect(mail.text).toContain("理由:\n修正を確認しました。");
    expect(mail.text).not.toContain("非公開のため");
    expect(mail.text).not.toContain("販売停止中");
    expect(mail.text).toContain(productUrl);
  });

  it("公開停止の間に販売を止めた商品は、販売停止中であることと、再開の仕方を書く(FR-183)", () => {
    const mail = mailFor({ archived: false, salesStopped: true });

    expect(mail.text).toContain("販売停止中のため、注文は受け付けていません");
    expect(mail.text).toContain("販売を再開する");
    expect(mail.text).not.toContain("注文を受け付けています");
    expect(mail.text).not.toContain("非公開のため");
  });

  it("森びとが非公開にしている商品は、お客さんに表示されていないことと、戻し方を書く(FR-183)", () => {
    // 非公開の商品は、販売を止めていても、非公開であることだけを書く(公開に戻すと、販売停止中であることが一覧で分かる)。
    const mail = mailFor({ archived: true, salesStopped: true });

    expect(mail.text).toContain("非公開のため、お客さんには表示されていません");
    expect(mail.text).toContain(
      "商品の一覧の「非公開」のタブで「公開する」を押してください",
    );
    expect(mail.text).not.toContain("販売停止中");
    expect(mail.text).not.toContain("注文を受け付けています");
  });
});
