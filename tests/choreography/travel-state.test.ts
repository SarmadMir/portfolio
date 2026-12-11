import { describe, expect, it } from "vitest";
import { counter, focusOf, scrollForWindow, windowAt } from "@/components/motion/travel-state";

describe("the Work strip's travel", () => {
  it("windowAt: the window nearest the strip's position", () => {
    expect(windowAt(0, 2)).toBe(0);
    expect(windowAt(0.49, 2)).toBe(0);
    expect(windowAt(0.51, 2)).toBe(1);
    expect(windowAt(1, 2)).toBe(1);
    expect(windowAt(0.5, 3)).toBe(1);
    expect(windowAt(0.8, 3)).toBe(2);
    // Out of range and single-window strips do not throw or run off the end.
    expect(windowAt(-0.2, 3)).toBe(0);
    expect(windowAt(1.4, 3)).toBe(2);
    expect(windowAt(0.7, 1)).toBe(0);
  });

  it("focusOf: 1 on the window in focus, 0 a whole window away, linear between", () => {
    expect(focusOf(0, 0, 2)).toBe(1);
    expect(focusOf(0, 1, 2)).toBe(0);
    expect(focusOf(1, 1, 2)).toBe(1);
    expect(focusOf(0.25, 0, 2)).toBeCloseTo(0.75, 6);
    expect(focusOf(0.25, 1, 2)).toBeCloseTo(0.25, 6);
    expect(focusOf(0.5, 0, 3)).toBe(0);
    expect(focusOf(0.5, 1, 3)).toBe(1);
    expect(focusOf(0.9, 0, 1)).toBe(1);
  });

  it("scrollForWindow: where the page must be for a window to be in focus", () => {
    expect(scrollForWindow(2800, 3600, 0, 2)).toBe(2800);
    expect(scrollForWindow(2800, 3600, 1, 2)).toBe(3600);
    expect(scrollForWindow(1000, 2000, 1, 3)).toBe(1500);
    expect(scrollForWindow(1000, 2000, 0, 1)).toBe(1000);
  });

  it("counter: two digits each, as the windows' title bars write it", () => {
    expect(counter(0, 2)).toBe("01 / 02");
    expect(counter(1, 2)).toBe("02 / 02");
    expect(counter(9, 12)).toBe("10 / 12");
  });
});
