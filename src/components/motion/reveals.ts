import { gsap } from "@/lib/motion/gsap";
import { SplitText } from "@/lib/motion/split-text";
import { motion } from "@/lib/motion/tokens";

/** Where in the viewport a thing starts to arrive: just inside the bottom edge. */
const ENTER = "top 88%";
/** Between the members of a group, in seconds. */
const STAGGER = 0.08;

/**
 * Things arriving as the page reaches them, once each. Titles rise letter by
 * letter out of a mask; windows open; text and controls rise 16px. Only opacity
 * hides anything, so everything stays reachable by keyboard and by a reader
 * before it has arrived. Returns what undoes the splits.
 */
export function reveals(): () => void {
  const { slow, standard } = motion();
  const splits: SplitText[] = [];

  for (const title of gsap.utils.toArray<HTMLElement>("[data-section-title]")) {
    // Work's title is not drawn on the wide frame.
    if (title.offsetWidth <= 1) continue;
    const split = SplitText.create(title, { type: "chars", mask: "chars" });
    splits.push(split);
    gsap.from(split.chars, {
      yPercent: 110,
      duration: slow,
      ease: standard,
      stagger: 0.03,
      scrollTrigger: { trigger: title, start: "top 92%", once: true },
      onComplete: () => split.revert(),
    });
  }

  for (const element of gsap.utils.toArray<HTMLElement>("[data-reveal]")) {
    const opening = element.dataset.reveal === "open";
    gsap.from(element, {
      opacity: 0,
      ...(opening ? { scale: 0.96 } : { y: 16 }),
      duration: slow,
      ease: standard,
      scrollTrigger: { trigger: element, start: ENTER, once: true },
    });
  }

  for (const group of gsap.utils.toArray<HTMLElement>("[data-reveal-stagger]")) {
    gsap.from(group.children, {
      opacity: 0,
      y: 16,
      duration: slow,
      ease: standard,
      stagger: STAGGER,
      scrollTrigger: { trigger: group, start: ENTER, once: true },
    });
  }

  // The signature is written once, when About is reached: 1.6s, as the build notes give it.
  const stroke = document.querySelector<SVGPathElement>("[data-signature] path");
  if (stroke) {
    gsap.fromTo(
      stroke,
      { strokeDasharray: 1, strokeDashoffset: 1 },
      { strokeDashoffset: 0, duration: 1.6, ease: standard, scrollTrigger: { trigger: stroke, start: "top 80%", once: true } },
    );
  }

  return () => {
    for (const split of splits) split.revert();
  };
}
