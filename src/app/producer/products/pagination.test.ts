import { describe, expect, it } from "vitest";

import { visiblePages } from "./pagination";

describe("visiblePages", () => {
  it("1ページだけのときは、1だけ", () => {
    expect(visiblePages(1, 1)).toEqual([1]);
  });

  it("ページが少ないときは、すべてを示す", () => {
    expect(visiblePages(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(visiblePages(3, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it("ページが多いときは、最初と最後と、今のページの前後2つだけを示し、間を省く", () => {
    expect(visiblePages(1, 10)).toEqual([1, 2, 3, null, 10]);
    expect(visiblePages(5, 10)).toEqual([1, 2, 3, 4, 5, 6, 7, null, 10]);
    expect(visiblePages(6, 12)).toEqual([1, null, 4, 5, 6, 7, 8, null, 12]);
    expect(visiblePages(10, 10)).toEqual([1, null, 8, 9, 10]);
  });

  it("間が1ページだけのときは、省かずに示す", () => {
    expect(visiblePages(4, 10)).toEqual([1, 2, 3, 4, 5, 6, null, 10]);
    expect(visiblePages(5, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});
