import { rawRgb } from "./colour";
import { START_ROT } from "./framing";

/**
 * The boot cube's light, as plain numbers: one ambient and one white key, in
 * the prototype's units (r128, where intensity 1 lit a surface to its own
 * colour; cube-object.ts scales them for three 0.182).
 *
 * One face reads brighter because the key falls on it, never because it is
 * tinted: the key is aimed at the carved face. While the cube solves, that
 * face catches most of it, the top less and the far side almost none, so the
 * three faces in view are three clear tones of one stone. As the cube squares
 * up the carved face turns into the same light, so it holds.
 */

export type Vec3 = readonly [number, number, number];

/** A direction in the cube's own space, turned by a pose the way three turns the cube (about y, then x). */
export function turn([x, y, z]: Vec3, pose: { x: number; y: number }): Vec3 {
  const [cy, sy, cx, sx] = [Math.cos(pose.y), Math.sin(pose.y), Math.cos(pose.x), Math.sin(pose.x)];
  const [x1, z1] = [x * cy + z * sy, -x * sy + z * cy];
  return [x1, y * cx - z1 * sx, y * sx + z1 * cx];
}

const normalise = (v: Vec3): Vec3 => {
  const length = Math.hypot(...v);
  return [v[0] / length, v[1] / length, v[2] / length];
};

/** How square to the key each face in view stands at the start pose (the cosine of its angle to the light). */
const KEY_FALLS_ON = { side: 0.12, top: 0.42, front: 0.9 } as const;

/** Towards the key, in the world: from the left, about level, from the camera's side. */
export const KEY_DIRECTION: Vec3 = normalise(turn([KEY_FALLS_ON.side, KEY_FALLS_ON.top, KEY_FALLS_ON.front], START_ROT));

export interface LightLevels {
  ambient: number;
  key: number;
}

/**
 * On basalt the stone is dark and takes a strong key: the lit face reads as lit
 * stone and the shaded side still stands off the ground. On limestone the
 * stone is nearly white already, so the key is gentle: a strong one would burn
 * the lit face and its carve to white (and clip the channels unevenly, which
 * tints it).
 */
export const LIGHT_LEVELS: Record<"dark" | "light", LightLevels> = {
  dark: { ambient: 0.66, key: 1.6 },
  light: { ambient: 0.63, key: 0.58 },
};

/** The levels for a theme, told apart by its ground. */
export function lightLevels(ground: string): LightLevels {
  const [r, g, b] = rawRgb(ground);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.5 ? LIGHT_LEVELS.light : LIGHT_LEVELS.dark;
}

/** What a face's colour is multiplied by: the ambient, plus the share of the key its normal catches. */
export function lightOn(normal: Vec3, levels: LightLevels): number {
  const facing = normal[0] * KEY_DIRECTION[0] + normal[1] * KEY_DIRECTION[1] + normal[2] * KEY_DIRECTION[2];
  return levels.ambient + levels.key * Math.max(0, facing);
}
