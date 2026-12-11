import { gsap } from "@/lib/motion/gsap";
import { motion } from "@/lib/motion/tokens";

/** The fold's frames: lying back from its top edge, and dropped below its place. */
const TILT = -12;
const DROP = 64;

/**
 * Folds between sections (the design system's Motion): a section marked
 * `data-fold` on its content swings up from its top edge as it arrives, from
 * lying back to flat, scrubbed by the scroll on ease-standard frames. Folds sit
 * only on sections whose own object does not move on scroll (not Hero, Work or
 * Play). The end clamps to the page, so the last section always lands flat.
 * Wide frames with motion only: phones and reduced motion keep the arrivals.
 * Returns what puts the content back.
 */
export function folds(): () => void {
  const { standard } = motion();
  const tweens = gsap.utils.toArray<HTMLElement>("[data-fold]").map((element) => {
    const section = element.closest("section") ?? element.parentElement ?? element;
    gsap.set(section, { perspective: 1600 });
    return gsap.fromTo(
      element,
      { rotationX: TILT, y: DROP, transformOrigin: "50% 0%" },
      {
        rotationX: 0,
        y: 0,
        ease: standard,
        scrollTrigger: { trigger: section, start: "top 95%", end: "clamp(top 35%)", scrub: true },
      },
    );
  });
  return () => {
    for (const tween of tweens) {
      const element = tween.targets()[0] as HTMLElement;
      tween.scrollTrigger?.kill();
      tween.kill();
      gsap.set(element, { clearProps: "transform,transformOrigin" });
      const section = element.closest("section") ?? element.parentElement;
      if (section) gsap.set(section, { clearProps: "perspective" });
    }
  };
}
