import { describe, expect, it } from "vitest";
import { rawRgb } from "@/components/boot/colour";
import { START_ROT } from "@/components/boot/framing";
import { KEY_DIRECTION, LIGHT_LEVELS, lightLevels, lightOn, turn } from "@/components/boot/lighting";
import source from "@/styles/tokens.json";

type Theme = "dark" | "light";
const token = (name: string, theme: Theme) => {
  const found = source.color.tokens.find((entry) => entry.name === name);
  if (!found || typeof found.value !== "object") throw new Error(`no colour token ${name}`);
  return (found.value as Record<Theme, string>)[theme];
};
const theme = (id: Theme) => ({ ground: token("ground", id), stone: token("cube-stone", id), groove: token("carve-groove", id) });

/** Relative luminance of raw numbers (no decoding: the boot draws them as they are). */
const luma = ([r, g, b]: readonly number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const under = (css: string, light: number) => rawRgb(css).map((channel) => channel * light);

// The three faces the camera sees while the cube solves, and the carved face once it squares up.
const front = turn([0, 0, 1], START_ROT);
const top = turn([0, 1, 0], START_ROT);
const side = turn([1, 0, 0], START_ROT);
const squared = [0, 0, 1] as const;

describe("the boot cube's light", () => {
  it("is a unit direction, and turning keeps lengths", () => {
    expect(Math.hypot(...KEY_DIRECTION)).toBeCloseTo(1, 9);
    expect(Math.hypot(...front)).toBeCloseTo(1, 9);
    // The faces stay at right angles to each other.
    const dot = (a: readonly number[], b: readonly number[]) => a.reduce((sum, value, axis) => sum + value * b[axis], 0);
    expect(dot(front, top)).toBeCloseTo(0, 9);
    expect(dot(front, side)).toBeCloseTo(0, 9);
  });

  it("chooses its levels by the ground: a strong key on basalt, a gentle one on limestone", () => {
    expect(lightLevels(token("ground", "dark"))).toEqual(LIGHT_LEVELS.dark);
    expect(lightLevels(token("ground", "light"))).toEqual(LIGHT_LEVELS.light);
  });

  for (const id of ["dark", "light"] as const) {
    const levels = LIGHT_LEVELS[id];

    it(`${id}: one face reads brighter because the key falls on it: the carved face, then the top, then the side`, () => {
      expect(lightOn(front, levels)).toBeGreaterThan(lightOn(top, levels) * 1.2);
      expect(lightOn(top, levels)).toBeGreaterThan(lightOn(side, levels) * 1.2);
    });

    it(`${id}: the key holds as the cube squares up: the carved face keeps its light`, () => {
      expect(lightOn(squared, levels) / lightOn(front, levels)).toBeCloseTo(1, 1);
    });

    it(`${id}: the lit face never burns out, so the carve still reads and clipping tints nothing`, () => {
      const { stone, groove } = theme(id);
      for (const light of [lightOn(front, levels), lightOn(squared, levels)]) {
        for (const channel of under(stone, light)) expect(channel).toBeLessThan(1);
        for (const channel of under(groove, light)) expect(channel).toBeLessThan(1);
        // The groove's floor is darker than the stone around it.
        expect(luma(under(groove, light))).toBeLessThan(luma(under(stone, light)) - 0.04);
      }
    });
  }

  it("dark: the lit face reads as lit stone, well off the ground, and the shadow side still stands clear of it", () => {
    const { ground, stone } = theme("dark");
    const levels = LIGHT_LEVELS.dark;
    expect(luma(under(stone, lightOn(front, levels)))).toBeGreaterThan(luma(rawRgb(ground)) * 3.5);
    // At least a dozen levels of 255 above the ground: the silhouette is whole.
    expect(luma(under(stone, lightOn(side, levels))) - luma(rawRgb(ground))).toBeGreaterThan(12 / 255);
  });

  it("light: the lit face is the brightest thing in the frame, and the side reads as shade", () => {
    const { ground, stone } = theme("light");
    const levels = LIGHT_LEVELS.light;
    expect(luma(under(stone, lightOn(front, levels)))).toBeGreaterThan(luma(rawRgb(ground)));
    expect(luma(under(stone, lightOn(side, levels)))).toBeLessThan(luma(rawRgb(ground)) * 0.75);
  });
});
