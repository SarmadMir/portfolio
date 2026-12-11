import { describe, expect, it } from "vitest";
import { REVEAL_LINE, REVEAL_MARGIN, hasReached, kerningMargins, lettersOf, riseMs, staggerDelay, wasThere } from "@/components/motion/reveal-state";

describe("when a thing arrives", () => {
  it("has reached the page once its top edge is inside the top 88% of the viewport", () => {
    expect(REVEAL_LINE).toBe(0.88);
    expect(hasReached(900, 1000)).toBe(false);
    expect(hasReached(880, 1000)).toBe(false);
    expect(hasReached(879, 1000)).toBe(true);
    // Scrolled past, above the viewport: reached long ago.
    expect(hasReached(-400, 1000)).toBe(true);
  });

  it("gives the observer the same line as a bottom margin", () => {
    expect(REVEAL_MARGIN).toBe("0px 0px -12% 0px");
  });

  it("was simply there if any of it was on screen, or above, when the choreography started", () => {
    expect(wasThere(999, 1000)).toBe(true);
    expect(wasThere(-200, 1000)).toBe(true);
    expect(wasThere(1000, 1000)).toBe(false);
    expect(wasThere(1400, 1000)).toBe(false);
  });

  it("staggers the members of a group by 80ms", () => {
    expect([0, 1, 2, 5].map((index) => staggerDelay(index))).toEqual(["0ms", "80ms", "160ms", "400ms"]);
  });

  it("splits a title into its letters, 30ms apart, keeping a space as a gap that does not collapse", () => {
    expect(lettersOf("Play")).toEqual([
      { letter: "P", delay: "0ms" },
      { letter: "l", delay: "30ms" },
      { letter: "a", delay: "60ms" },
      { letter: "y", delay: "90ms" },
    ]);
    expect(lettersOf("At work").map((part) => part.letter)).toEqual(["A", "t", "\u00a0", "w", "o", "r", "k"]);
    // One letter per character as a reader sees it, not per code unit.
    expect(lettersOf("a\u{1F3C0}b").map((part) => part.letter)).toEqual(["a", "\u{1F3C0}", "b"]);
  });

  it("knows how long a title takes to rise: the last letter's wait, then duration-slow", () => {
    expect(lettersOf("Play").length).toBe(4);
    expect(riseMs(4, 480)).toBe(90 + 480);
    expect(riseMs(0, 480)).toBe(480);
  });

  it("gives letters set as separate boxes their kerning back: a margin before each letter that moved", () => {
    // "Work" on a phone: whole, the o tucks 1.46px under the W; as separate boxes it does not.
    const whole = [16, 51.06, 72.7, 86.81];
    const apart = [16, 52.52, 74.16, 88.28];
    expect(kerningMargins(whole, apart)).toEqual([0, -1.46, 0, 0]);
    // Nothing kerned (differences under a twentieth of a pixel are measurement noise): nothing to do.
    expect(kerningMargins([64, 96.55, 124.58], [64, 96.56, 124.59])).toEqual([0, 0, 0]);
    // Two pairs: each margin is on top of the ones before it.
    expect(kerningMargins([0, 9, 17, 27], [0, 10, 20, 30])).toEqual([0, -1, -2, 0]);
    // Where the title starts on the page does not matter, only where its letters are within it.
    expect(kerningMargins([100, 109], [20, 30])).toEqual([0, -1]);
  });
});
