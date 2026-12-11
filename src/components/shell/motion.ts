import { cubicBezier, parseCubicBezier, parseDuration } from "@/app/lab/cube/motion-tokens";
import { Flip } from "@/lib/motion/flip";
import { gsap } from "@/lib/motion/gsap";
import { MARK_APEX_M, markPath } from "@/lib/mark";

/**
 * The shell's motion tokens as seconds and easing functions, read from the CSS
 * variables each time they are needed: nothing here repeats a token.
 * Call from effects and event handlers only (it reads the document).
 */
export interface ShellMotion {
  fast: number;
  base: number;
  slow: number;
  standard: (t: number) => number;
  spring: (t: number) => number;
}

export function shellMotion(): ShellMotion {
  const style = getComputedStyle(document.documentElement);
  const seconds = (name: string) => parseDuration(style.getPropertyValue(name)) / 1000;
  const ease = (name: string) => cubicBezier(...parseCubicBezier(style.getPropertyValue(name)));
  return {
    fast: seconds("--duration-fast"),
    base: seconds("--duration-base"),
    slow: seconds("--duration-slow"),
    standard: ease("--ease-standard"),
    spring: ease("--ease-spring"),
  };
}

/** The lens's box inside the bar, in px. */
export interface LensBox {
  x: number;
  w: number;
  h: number;
}

/** The custom properties the lens is placed by; the only thing travel touches. */
const LENS_PROPS = "--lens-x,--lens-w,--lens-h";

const px = (value: number) => `${value}px`;

/** Puts the lens on a box at once, ending any travel in flight. */
export function setLens(lens: HTMLElement, box: LensBox): void {
  gsap.killTweensOf(lens, LENS_PROPS);
  lens.style.setProperty("--lens-x", px(box.x));
  lens.style.setProperty("--lens-w", px(box.w));
  lens.style.setProperty("--lens-h", px(box.h));
}

/**
 * Sends the lens to a box: position and width at duration-base on ease-spring.
 * The lens reads its box from three custom properties, so those are what travels.
 */
export function travelLens(lens: HTMLElement, box: LensBox, motion: ShellMotion, onArrive: () => void): void {
  gsap.to(lens, {
    "--lens-x": px(box.x),
    "--lens-w": px(box.w),
    "--lens-h": px(box.h),
    duration: motion.base,
    ease: motion.spring,
    overwrite: "auto",
    onComplete: onArrive,
  });
}

/** True while the lens is on its way to an item (a fade on the lens does not count). */
export function isTravelling(lens: HTMLElement): boolean {
  return gsap.getTweensOf(lens).some((tween) => tween.isActive() && "--lens-x" in tween.vars);
}

/** The Home mark's apex, tweened as a plain number and written to the path's d. */
export function bendMark(path: SVGPathElement, state: { apex: number }, to: number, hover: boolean, motion: ShellMotion): void {
  const write = () => path.setAttribute("d", markPath(state.apex));
  gsap.to(state, {
    apex: to,
    duration: hover ? motion.base : motion.slow,
    ease: hover ? motion.standard : motion.spring,
    overwrite: true,
    onUpdate: write,
    onComplete: write,
  });
}

/** The mark at rest, bent. */
export const RESTING_APEX = MARK_APEX_M;

/** What Flip records of the bar besides its box: its corner radius. */
export const FLIP_PROPS ="borderRadius";

/** The bar as Flip saw it, and how far the page had scrolled at that moment. */
export interface BarSnapshot {
  state: ReturnType<typeof Flip.getState>;
  scrollX: number;
  scrollY: number;
}

export function record(bar: HTMLElement): BarSnapshot {
  return { state: Flip.getState(bar, FLIP_PROPS), scrollX: window.scrollX, scrollY: window.scrollY };
}

/**
 * Flip measures a fixed element in page coordinates, so a state recorded before
 * the page scrolled would start the morph that many pixels away. The bar does
 * not move with the page: put the recorded matrix back on today's scroll.
 */
export function rebased({ state, scrollX, scrollY }: BarSnapshot): ReturnType<typeof Flip.getState> {
  for (const element of state.elementStates) {
    element.matrix.e += window.scrollX - scrollX;
    element.matrix.f += window.scrollY - scrollY;
  }
  return state;
}
