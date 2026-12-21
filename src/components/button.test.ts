import { describe, expect, it } from "vitest";
import { buttonClass } from "./button";

describe("buttonClass", () => {
  it("指定しないときは、主なボタンの大きさ md にする", () => {
    const value = buttonClass();
    expect(value).toContain("bg-brand ");
    expect(value).toContain("min-h-12");
  });

  it("購入のボタンは柿色にする", () => {
    expect(buttonClass({ variant: "buy" })).toContain("bg-buy ");
  });

  it("小さいボタンは高さ 40px にする", () => {
    expect(buttonClass({ size: "sm" })).toContain("min-h-10");
  });

  it("文字だけのボタンは、大きさの指定を使わず、押す場所を 44px にする", () => {
    const value = buttonClass({ variant: "text", size: "md" });
    expect(value).not.toContain("min-h-12");
    expect(value).toContain("min-h-11");
  });

  it("fullWidth で横いっぱいにする", () => {
    expect(buttonClass({ fullWidth: true })).toContain("w-full");
    expect(buttonClass()).not.toContain("w-full");
  });

  it("横の余白は、ふつうは大きさに合わせ、横いっぱいのボタンでは 8px にする", () => {
    expect(buttonClass()).toContain("px-7");
    expect(buttonClass({ size: "sm" })).toContain("px-5");
    const full = buttonClass({ fullWidth: true });
    expect(full).toContain("px-2");
    expect(full).not.toContain("px-7");
    expect(buttonClass({ variant: "text", fullWidth: true })).not.toContain(
      "px-2",
    );
  });
});
