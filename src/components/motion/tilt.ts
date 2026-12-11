import { gsap } from "@/lib/motion/gsap";
import { motion } from "@/lib/motion/tokens";

/** The furthest the card leans, in degrees. */
const LEAN = 5;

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
    const box = card.getBoundingClientRect();
    const across = (event.clientX - box.left) / box.width - 0.5;
    const down = (event.clientY - box.top) / box.height - 0.5;
    leanX(-down * 2 * LEAN);
    leanY(across * 2 * LEAN);
  };
  const leave = () => {
    gsap.to(card, { rotationX: 0, rotationY: 0, duration: slow, ease: spring, overwrite: true });
  };

  card.addEventListener("pointermove", move);
  card.addEventListener("pointerleave", leave);
  return () => {
    card.removeEventListener("pointermove", move);
    card.removeEventListener("pointerleave", leave);
  };
}
