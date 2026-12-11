import { gsap } from "@/lib/motion/gsap";

/** A data-parallax of 1 drifts this many pixels either side of rest. */
const REACH = 120;

/**
 * Depth by scroll, wide frame only. A slab marked data-parallax drifts against
 * the page as it crosses the viewport (negative: slower than the page, so it
 * sits deeper). The hero's words fall behind and dim as the page leaves them.
 * All of it is scrubbed: it moves only while the page does.
 */
export function parallax(): void {
  for (const element of gsap.utils.toArray<HTMLElement>("[data-parallax]")) {
    const depth = Number(element.dataset.parallax);
    if (!Number.isFinite(depth) || depth === 0) continue;
    gsap.fromTo(
      element,
      { y: depth * REACH },
      {
        y: -depth * REACH,
        ease: "none",
        scrollTrigger: { trigger: element, start: "top bottom", end: "bottom top", scrub: true },
      },
    );
  }

  const words = document.getElementById("hero-name")?.parentElement;
  const hero = document.getElementById("top");
  // The cue to scroll has done its job as soon as the page moves.
  const cue = hero?.querySelector<HTMLElement>(":scope > p[aria-hidden]");
  if (cue && hero) {
    gsap.to(cue, { opacity: 0, ease: "none", scrollTrigger: { trigger: hero, start: "top top", end: "top+=180 top", scrub: true } });
  }
  if (words && hero) {
    gsap.to(words, {
      y: () => window.innerHeight * 0.16,
      opacity: 0,
      ease: "none",
      scrollTrigger: { trigger: hero, start: "top top", end: "bottom 30%", scrub: true, invalidateOnRefresh: true },
    });
  }
}
