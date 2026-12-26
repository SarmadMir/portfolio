import { describe, expect, it } from "vitest";
import { currentSection, dockFor, isPastHero, keyTarget, lensTarget, smallBarShown, smallControlShown, type SectionTop } from "@/components/shell/taskbar-state";

describe("which section the visitor is in", () => {
  // Tops of the sections, relative to the viewport, in page order.
  const tops = (scrolled: number): SectionTop[] => [
    { id: "about", top: 900 - scrolled },
    { id: "work", top: 2700 - scrolled },
    { id: "play", top: 3700 - scrolled },
    { id: "contact", top: 4300 - scrolled },
  ];

  it("is home until the first section's top reaches the probe line", () => {
    expect(currentSection(tops(0), 360)).toBe("home");
    expect(currentSection(tops(539), 360)).toBe("home");
    expect(currentSection(tops(540), 360)).toBe("about");
  });

  it("is the last section whose top has passed the probe line", () => {
    expect(currentSection(tops(2400), 360)).toBe("work");
    expect(currentSection(tops(3400), 360)).toBe("play");
    expect(currentSection(tops(9999), 360)).toBe("contact");
  });
});

describe("the pill", () => {
  it("replaces the bar once the hero has scrolled under it, on the wide frame only", () => {
    expect(isPastHero({ heroBottom: 900, barBottom: 72, wide: true })).toBe(false);
    expect(isPastHero({ heroBottom: 73, barBottom: 72, wide: true })).toBe(false);
    expect(isPastHero({ heroBottom: 72, barBottom: 72, wide: true })).toBe(true);
    expect(isPastHero({ heroBottom: -400, barBottom: 72, wide: false })).toBe(false);
  });
});

describe("the lens", () => {
  it("sits on what the visitor points at or focuses, else on the section in view", () => {
    expect(lensTarget({ current: "about", hovered: null, focused: null })).toBe("about");
    expect(lensTarget({ current: "about", hovered: "work", focused: null })).toBe("work");
    expect(lensTarget({ current: "about", hovered: null, focused: "contact" })).toBe("contact");
    // The pointer is the more recent intent when both are set.
    expect(lensTarget({ current: "about", hovered: "play", focused: "contact" })).toBe("play");
  });
});

describe("the docked title", () => {
  it("is the section's name", () => {
    expect(dockFor("about", null)).toEqual({ eyebrow: null, title: "About" });
    expect(dockFor("contact", null)).toEqual({ eyebrow: null, title: "Contact" });
  });

  it("in Work, is the window in focus under the section's name", () => {
    expect(dockFor("work", "Input2PDF")).toEqual({ eyebrow: "Work", title: "Input2PDF" });
    expect(dockFor("work", null)).toEqual({ eyebrow: null, title: "Work" });
  });

  it("is empty at home: the pill never shows over the hero", () => {
    expect(dockFor("home", null)).toEqual({ eyebrow: null, title: "" });
  });
});

describe("the small frame's bar: hides on the way down, returns on the way up", () => {
  const base = { shown: true, y: 500, lastY: 500, max: 4000, focusInside: false };

  it("hides when the page moves down and returns when it moves up", () => {
    expect(smallBarShown({ ...base, y: 560, lastY: 500 })).toBe(false);
    expect(smallBarShown({ ...base, shown: false, y: 540, lastY: 560 })).toBe(true);
  });

  it("keeps its state through jitter, and when the page does not move", () => {
    expect(smallBarShown({ ...base, y: 501, lastY: 500 })).toBe(true);
    expect(smallBarShown({ ...base, shown: false, y: 499, lastY: 500 })).toBe(false);
    expect(smallBarShown({ ...base, shown: false })).toBe(false);
  });

  it("is always shown at the top of the page and at the bottom of it", () => {
    expect(smallBarShown({ ...base, shown: false, y: 10, lastY: 0 })).toBe(true);
    expect(smallBarShown({ ...base, shown: false, y: -30, lastY: 0 })).toBe(true);
    expect(smallBarShown({ ...base, shown: false, y: 3990, lastY: 3900 })).toBe(true);
  });

  it("is always shown while focus is inside it", () => {
    expect(smallBarShown({ ...base, y: 900, lastY: 500, focusInside: true })).toBe(true);
  });
});

describe("the small frame's theme control: goes with the bar, but stays away at the bottom of the page", () => {
  const base = { shown: true, y: 500, lastY: 500, max: 4000, focusInside: false };

  it("hides and returns with the bar on the way down and up, and is shown at the top", () => {
    expect(smallControlShown({ ...base, y: 560, lastY: 500 })).toBe(false);
    expect(smallControlShown({ ...base, shown: false, y: 540, lastY: 560 })).toBe(true);
    expect(smallControlShown({ ...base, shown: false, y: 10, lastY: 0 })).toBe(true);
  });

  it("is not shown at the bottom of the page, where the contact buttons and the form sit under it", () => {
    expect(smallControlShown({ ...base, y: 3990, lastY: 3900 })).toBe(false);
    expect(smallControlShown({ ...base, shown: false, y: 4000, lastY: 4000 })).toBe(false);
    // Moving up inside the bottom zone is still the bottom.
    expect(smallControlShown({ ...base, shown: false, y: 3990, lastY: 4000 })).toBe(false);
    // Out of it on the way up, it returns.
    expect(smallControlShown({ ...base, shown: false, y: 3960, lastY: 4000 })).toBe(true);
  });

  it("is shown at the bottom of the page while focus is in it", () => {
    expect(smallControlShown({ ...base, shown: false, y: 4000, lastY: 3900, focusInside: true })).toBe(true);
  });

  it("is shown on a page too short to scroll, where the top and the bottom are the same place", () => {
    expect(smallControlShown({ ...base, shown: false, y: 0, lastY: 0, max: 0 })).toBe(true);
  });
});

describe("arrow keys across the bar's items", () => {
  it("moves one item, wrapping at the ends", () => {
    expect(keyTarget("ArrowRight", 0, 5)).toBe(1);
    expect(keyTarget("ArrowRight", 4, 5)).toBe(0);
    expect(keyTarget("ArrowLeft", 2, 5)).toBe(1);
    expect(keyTarget("ArrowLeft", 0, 5)).toBe(4);
  });

  it("sends Home to the first item and End to the last", () => {
    expect(keyTarget("Home", 3, 5)).toBe(0);
    expect(keyTarget("End", 1, 5)).toBe(4);
  });

  it("ignores every other key, and focus that is not on an item", () => {
    expect(keyTarget("ArrowDown", 1, 5)).toBeNull();
    expect(keyTarget("a", 1, 5)).toBeNull();
    expect(keyTarget("ArrowRight", -1, 5)).toBeNull();
    expect(keyTarget("ArrowRight", 0, 0)).toBeNull();
  });
});
