import { describe, expect, it } from "vitest";
import { LEAN, leanFor } from "@/components/motion/tilt-state";

/** A 560 by 320 card whose centre is at (700, 400). */
const card = { centreX: 700, centreY: 400, width: 560, height: 320 };

describe("the card's lean", () => {
  it("is level under a pointer at its centre", () => {
    expect(leanFor(700, 400, card)).toEqual({ rotationX: 0, rotationY: 0 });
  });

  it("leans towards the pointer: the full lean at an edge, half of it half-way there", () => {
    expect(LEAN).toBe(5);
    // Right edge: the right side goes away from the visitor.
    expect(leanFor(980, 400, card)).toEqual({ rotationX: 0, rotationY: 5 });
    expect(leanFor(840, 400, card)).toEqual({ rotationX: 0, rotationY: 2.5 });
    // Bottom edge: the top comes forward.
    expect(leanFor(700, 560, card)).toEqual({ rotationX: -5, rotationY: 0 });
    expect(leanFor(420, 240, card)).toEqual({ rotationX: 5, rotationY: -5 });
  });

  it("never leans further than the full lean, however far outside the pointer is reported", () => {
    // A leaning card's outline reaches a little past its box at rest, so a pointer can be over it and outside that box.
    expect(leanFor(1400, 900, card)).toEqual({ rotationX: -5, rotationY: 5 });
    expect(leanFor(0, 0, card)).toEqual({ rotationX: 5, rotationY: -5 });
  });

  it("is level for a card with no size (not laid out yet)", () => {
    expect(leanFor(10, 10, { centreX: 0, centreY: 0, width: 0, height: 0 })).toEqual({ rotationX: 0, rotationY: 0 });
  });
});
