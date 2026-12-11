"use client";

import { useEffect, useRef } from "react";
import { ScrollTrigger, gsap, useGSAP } from "@/lib/motion/gsap";
import { useLenis } from "@/lib/motion/SmoothScroll";
import { parallax } from "./parallax";
import { reveals } from "./reveals";
import { tilt } from "./tilt";
import { workTravel } from "./work-travel";

/**
 * The page's motion, layered over sections that are complete without it. The
 * sections stay server-rendered and say what moves with data attributes; this
 * is the one place that reads them. Under reduced motion nothing here runs and
 * the page is its static self. On the small frame things arrive, and nothing is
 * pinned or drifts.
 */
export function Choreography() {
  const lenis = useLenis();
  const scroller = useRef(lenis);
  useEffect(() => {
    scroller.current = lenis;
  }, [lenis]);

  useGSAP(() => {
    const scrollTo = (top: number) => {
      if (scroller.current) scroller.current.scrollTo(top);
      else window.scrollTo({ top });
    };

    const media = gsap.matchMedia();
    media.add(
      { moves: "(prefers-reduced-motion: no-preference)", wide: "(min-width: 768px)", fine: "(pointer: fine)" },
      (context) => {
        const { moves, wide, fine } = context.conditions as Record<string, boolean>;
        if (!moves) return;
        const undo = [reveals()];
        if (wide) {
          undo.push(workTravel(scrollTo));
          parallax();
          if (fine) undo.push(tilt());
        }
        return () => {
          for (const put of undo) put();
        };
      },
    );

    // Trigger positions are measured once. When the page changes height (faces
    // arriving, a game loading) they are measured again, once it has settled.
    let height = document.body.offsetHeight;
    let timer = 0;
    const observer = new ResizeObserver(() => {
      if (Math.abs(document.body.offsetHeight - height) < 1) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        ScrollTrigger.refresh();
        height = document.body.offsetHeight;
      }, 120);
    });
    observer.observe(document.body);

    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  });

  return null;
}
