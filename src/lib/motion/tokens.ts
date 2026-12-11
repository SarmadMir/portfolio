import { cubicBezier, parseCubicBezier, parseDuration } from "@/app/lab/cube/motion-tokens";

/**
 * The system's motion tokens in the units GSAP takes: seconds, and eases as
 * functions. Read from the CSS variables, so nothing here repeats a token.
 */
export interface Motion {
  fast: number;
  base: number;
  slow: number;
  boot: number;
  standard: (progress: number) => number;
  spring: (progress: number) => number;
}

let cached: Motion | null = null;

/** Call in the browser only (effects, event handlers). */
export function motion(): Motion {
  if (cached) return cached;
  const style = getComputedStyle(document.documentElement);
  const seconds = (name: string) => parseDuration(style.getPropertyValue(name)) / 1000;
  const ease = (name: string) => cubicBezier(...parseCubicBezier(style.getPropertyValue(name)));
  cached = {
    fast: seconds("--duration-fast"),
    base: seconds("--duration-base"),
    slow: seconds("--duration-slow"),
    boot: seconds("--duration-boot"),
    standard: ease("--ease-standard"),
    spring: ease("--ease-spring"),
  };
  return cached;
}
