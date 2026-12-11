"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "@/lib/motion/useReducedMotion";
import { cursorOver } from "./cursor-state";

/**
 * The cursor's dot (the design system's try-and-decide): 8px, following a
 * mouse at duration-fast, 24px over anything that can be pressed. It goes with
 * the system cursor and never replaces it. A finger or a pen never brings it,
 * and under reduced motion nothing follows the pointer at all.
 *
 * The dot is moved by writing one style on pointermove; the stylesheet's
 * transition does the following (styles/shell.css). Nothing re-renders.
 */
export function Cursor() {
  const dot = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const element = dot.current;
    if (!element || reduced) return;
    let shown = false;

    const hide = () => {
      shown = false;
      element.dataset.cursor = "hidden";
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") {
        if (shown) hide();
        return;
      }
      if (!shown) {
        // It appears where the pointer is, not from wherever it was left.
        element.style.transition = "none";
        element.style.translate = `${event.clientX}px ${event.clientY}px`;
        void element.offsetWidth;
        element.style.transition = "";
        shown = true;
      } else {
        element.style.translate = `${event.clientX}px ${event.clientY}px`;
      }
      const look = cursorOver(event.target instanceof Element ? event.target : null);
      if (element.dataset.cursor !== look) element.dataset.cursor = look;
    };

    const root = document.documentElement;
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", move, { passive: true });
    window.addEventListener("blur", hide);
    root.addEventListener("pointerleave", hide);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", move);
      window.removeEventListener("blur", hide);
      root.removeEventListener("pointerleave", hide);
      hide();
    };
  }, [reduced]);

  return <div ref={dot} aria-hidden data-cursor="hidden" />;
}
