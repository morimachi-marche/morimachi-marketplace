import { describe, expect, test } from "vitest";

import { payoutStateOf } from "./payout-state";

describe("売上の受け取りの状態", () => {
  test("Stripe のアカウントがまだないときは、準備中である", () => {
    expect(
      payoutStateOf({
        stripeAccountId: null,
        requirementsDue: false,
        paymentsEnabled: false,
      }),
    ).toBe("preparing");
  });

  test("求めがなく、支払いの受け付けが有効なときだけ、登録済みである", () => {
    expect(
      payoutStateOf({
        stripeAccountId: "acct_1",
        requirementsDue: false,
        paymentsEnabled: true,
      }),
    ).toBe("registered");
  });

  test("受け付けが有効で、Stripe が入力を待っているときは、登録ではなく、追加の情報が必要である", () => {
    expect(
      payoutStateOf({
        stripeAccountId: "acct_1",
        requirementsDue: true,
        paymentsEnabled: true,
      }),
    ).toBe("update_required");
  });

  test("受け付けが無効で、Stripe が入力を待っているときは、登録が必要である", () => {
    expect(
      payoutStateOf({
        stripeAccountId: "acct_1",
        requirementsDue: true,
        paymentsEnabled: false,
      }),
    ).toBe("required");
  });

  test("求めがなくても、支払いの受け付けが無効なら、登録済みにしない", () => {
    expect(
      payoutStateOf({
        stripeAccountId: "acct_1",
        requirementsDue: false,
        paymentsEnabled: false,
      }),
    ).toBe("in_progress");
  });
});
