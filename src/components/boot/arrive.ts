import { gsap } from "@/lib/motion/gsap";
import type { MotionTokens } from "@/lib/motion/motion-tokens";

/** The hero's items that arrive: they carry data-arrive. */
const SELECTOR = "[data-arrive]";
/** How far an item rises as it arrives, in px. */
const RISE = 8;
/** Set on <html> once the arrival has been started. */
export const ARRIVED_ATTRIBUTE = "data-arrived";

export function arrivalItems(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(SELECTOR)];
}

/** The items' start state, set just before whatever covered them goes. */
export function holdItems(items: readonly HTMLElement[]): void {
  gsap.set(items, { opacity: 0, y: RISE });
}

/**
 * The hero's items arrive one after another: a 120 ms stagger (duration-fast),
 * each rising 8 px and fading in over duration-base on ease-standard. Reduced
 * motion: they are simply there. Returns what to call to stop it.
 */
export function arrive(items: readonly HTMLElement[], tokens: MotionTokens, reduced: boolean): () => void {
  document.documentElement.setAttribute(ARRIVED_ATTRIBUTE, "");
  if (reduced || items.length === 0) return () => {};
  const tween = gsap.fromTo(
    items,
    { opacity: 0, y: RISE },
    {
      opacity: 1,
      y: 0,
      duration: tokens.baseMs / 1000,
      ease: tokens.standard,
      stagger: tokens.fastMs / 1000,
      clearProps: "opacity,transform",
      overwrite: "auto",
    },
  );
  return () => {
    tween.kill();
    gsap.set(items, { clearProps: "opacity,transform" });
  };
}
