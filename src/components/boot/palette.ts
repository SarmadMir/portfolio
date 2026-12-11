import { rawRgb } from "./colour";
import type { CubePalette } from "./cube-object";

const NAMES: Record<keyof CubePalette, string> = {
  ground: "--ground",
  stone: "--cube-stone",
  seam: "--cube-seam",
  groove: "--carve-groove",
  hi: "--carve-edge-hi",
  sh: "--carve-edge-sh",
};

/** The cube's colours from the theme's variables (hex). Pass getComputedStyle(document.documentElement). */
export function readPalette(style: Pick<CSSStyleDeclaration, "getPropertyValue">): CubePalette {
  const palette = {} as CubePalette;
  for (const key of Object.keys(NAMES) as (keyof CubePalette)[]) {
    const value = style.getPropertyValue(NAMES[key]).trim();
    try {
      rawRgb(value);
    } catch {
      throw new Error(`${NAMES[key]} is not a hex colour: "${value}"`);
    }
    palette[key] = value;
  }
  return palette;
}
