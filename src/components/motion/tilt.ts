import { gsap } from "@/lib/motion/gsap";
import { motion } from "@/lib/motion/tokens";
import { leanFor } from "./tilt-state";

/**
 * The business card leans towards a mouse that is over it and springs level
 * when the mouse leaves. Fine pointers on the wide frame only.
 */
export function tilt(): () => void {
  const card = document.querySelector<HTMLElement>("[data-card]");
  if (!card) return () => {};
  const { fast, slow, standard, spring } = motion();

  gsap.set(card, { transformPerspective: 900 });
  const leanX = gsap.quickTo(card, "rotationX", { duration: fast, ease: standard });
  const leanY = gsap.quickTo(card, "rotationY", { duration: fast, ease: standard });

  const move = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    // The centre of its outline and its laid-out size: the lean moves neither, where it does stretch the outline itself.
    const outline = card.getBoundingClientRect();
    const { rotationX, rotationY } = leanFor(event.clientX, event.clientY, {
      centreX: outline.left + outline.width / 2,
      centreY: outline.top + outline.height / 2,
      width: card.offsetWidth,
      height: card.offsetHeight,
    });
    leanX(rotationX);
    leanY(rotationY);
  };
  const leave = () => {
    gsap.to(card, { rotationX: 0, rotationY: 0, duration: slow, ease: spring, overwrite: true });
  };

  card.addEventListener("pointermove", move);
  card.addEventListener("pointerleave", leave);
  return () => {
    card.removeEventListener("pointermove", move);
    card.removeEventListener("pointerleave", leave);
    // The spring back was started from an event, outside the context that reverts the rest: end it here, level.
    gsap.killTweensOf(card, "rotationX,rotationY");
    gsap.set(card, { clearProps: "transform" });
  };
}
