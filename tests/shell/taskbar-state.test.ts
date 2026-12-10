import { describe, expect, it } from "vitest";
import { currentSection, dockFor, isPastHero, lensTarget, type SectionTop } from "@/components/shell/taskbar-state";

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
