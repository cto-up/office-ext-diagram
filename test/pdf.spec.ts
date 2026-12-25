import { expect, it } from "vitest";
import { pathOf, winAnsi } from "../panel/src/pdf";

it("writes what the standard fonts of a PDF hold, and says what they lack", () => {
  expect(winAnsi("Aé€…")).toEqual([0x41, 0xe9, 0x80, 0x85]);
  for (const lacking of ["東", "🚚", "ł", "\t"])
    expect(winAnsi(lacking)).toBeNull();
});

it("draws every part of a path the board makes", () => {
  expect(pathOf("M0 0 H10 V5 L1 2 Z")).toBe("0 0 m\n10 0 l\n10 5 l\n1 2 l\nh");
  expect(pathOf("M0 0 10 5 20 5")).toBe("0 0 m\n10 5 l\n20 5 l");
  expect(pathOf("M0 0 Q3 3 6 0")).toBe("0 0 m\n2 2 4 2 6 0 c");
  // Half a circle is two curves, through its top.
  const [, first, second] = pathOf("M0 0 A5 5 0 0 1 10 0").split("\n");
  expect(first).toMatch(/ 5 -5 c$/);
  expect(second).toMatch(/ 10 0 c$/);
  expect(() => pathOf("M0 0 S1 1 2 2")).toThrow();
});
