import type { Color } from "three";

/**
 * The prototype ran on three r128, which did no colour management: a colour's
 * numbers went through the lighting arithmetic and onto the screen as they
 * were. three 0.182 converts hex to linear light and the output back to sRGB.
 * To get the prototype's pixels the boot's materials are fed the raw numbers
 * (setRaw) and skip the output step (stripOutputEncoding), and its lights are
 * scaled the way r128's were.
 */

/** r128's lights were not physical: intensity 1 lit a surface to its own colour. In 0.182 that takes π. */
export const LEGACY_LIGHT_SCALE = Math.PI;

/** "#rrggbb" or "#rgb" as three numbers from 0 to 1, with no conversion. */
export function rawRgb(css: string): [number, number, number] {
  const hex = css.trim();
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex);
  if (!match) throw new Error(`Not a hex colour: "${css}"`);
  const digits = match[1].length === 3 ? [...match[1]].map((digit) => digit + digit).join("") : match[1];
  return [0, 2, 4].map((at) => parseInt(digits.slice(at, at + 2), 16) / 255) as [number, number, number];
}

/** Puts a colour's raw numbers into a three Color, bypassing its colour management. */
export function setRaw(target: Color, css: string): Color {
  const [r, g, b] = rawRgb(css);
  target.r = r;
  target.g = g;
  target.b = b;
  return target;
}

/** Removes the step that encodes the result for the screen; what the shader computed is what is drawn. */
export function stripOutputEncoding(fragmentShader: string): string {
  const step = "#include <colorspace_fragment>";
  if (!fragmentShader.includes(step)) throw new Error("three's fragment shader has no colorspace_fragment step to remove");
  return fragmentShader.replace(step, "");
}
