import { describe, expect, it } from "vitest";

import { isLowStock, LOW_STOCK_MAX } from "./low-stock";

describe("残りの数を示す在庫(FR-034)", () => {
  it("在庫が5以下のときに、残りの数を示す", () => {
    expect(LOW_STOCK_MAX).toBe(5);
    expect(isLowStock(1)).toBe(true);
    expect(isLowStock(5)).toBe(true);
    expect(isLowStock(6)).toBe(false);
    expect(isLowStock(100)).toBe(false);
  });
});
