"use client";

import { useEffect, useRef, useState } from "react";
import { ScrollTrigger, gsap, useGSAP } from "@/lib/motion/gsap";
import { useLenis } from "@/lib/motion/SmoothScroll";
import { motion } from "@/lib/motion/tokens";
import { folds } from "./folds";
import { heroFalls, slabsDrift } from "./parallax";
import { reveals } from "./reveals";
import { story } from "./story";
import { tilt } from "./tilt";
import { workTravel } from "./work-travel";

const MOVES = "(prefers-reduced-motion: no-preference)";
/** From here the bar is at the top: the hero's words fall behind, a card leans to the pointer. */
const WIDE = "(min-width: 768px)";
/** From here sections sit in two columns and Work is a strip. styles/work.css draws the same line. */
const COMPOSED = "(min-width: 1024px)";
const FINE = "(pointer: fine)";

/** The parts are set up one per idle period, in this order, so none of them lengthens the page's first task. */
const PARTS = 3;

/**
 * The page's motion, layered over sections that are complete without it. The
 * sections stay server-rendered and say what moves with data attributes; this
 * is the one place that reads them. Under reduced motion nothing here runs and
 * the page is its static self. In one column (under 1024px) things arrive, and
 * nothing is held or drifts.
 */
export function Choreography() {
  const lenis = useLenis();
  const scroller = useRef(lenis);
  useEffect(() => {
    scroller.current = lenis;
  }, [lenis]);

  // 0: nothing yet. Each idle period lets one more part in.
  const [parts, setParts] = useState(0);
  useEffect(() => {
    if (parts >= PARTS) return;
    const whenIdle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 60));
    const cancelIdle = window.cancelIdleCallback ?? window.clearTimeout;
    const handle = whenIdle(() => setParts((count) => count + 1), { timeout: 600 });
    return () => cancelIdle(handle);
  }, [parts]);

  // Says how far the setup has come (motion or not), from the first idle period: never in the hydration task.
  useEffect(() => {
    if (parts < 1) return;
    document.documentElement.dataset.choreography = String(parts);
  }, [parts]);
  useEffect(
    () => () => {
      delete document.documentElement.dataset.choreography;
    },
    [],
  );

  const travels = parts >= 1;
  const arrives = parts >= 2;
  const drifts = parts >= 3;

  // Work first: it changes what a scroll into the section does.
  useGSAP(
    () => {
      if (!travels) return;
      // Bringing a focused window in is a focus move: duration-base on the standard ease, not Lenis's long glide.
      const scrollTo = (top: number) => {
        const { base, standard } = motion();
        if (scroller.current) scroller.current.scrollTo(top, { duration: base, easing: standard });
        else window.scrollTo({ top });
      };
      gsap.matchMedia().add(`${MOVES} and ${COMPOSED}`, () => workTravel(scrollTo));
    },
    { dependencies: [travels] },
  );

  useGSAP(
    () => {
      if (!arrives) return;
      const media = gsap.matchMedia();
      media.add(MOVES, () => reveals());
      // Play's beats are told by the scroll at every width: the games' title screens play them.
      media.add(MOVES, () => story());
    },
    { dependencies: [arrives] },
  );

  useGSAP(
    () => {
      if (!drifts) return;
      const media = gsap.matchMedia();
      media.add(`${MOVES} and ${WIDE}`, () => heroFalls());
      media.add(`${MOVES} and ${COMPOSED}`, () => slabsDrift());
      media.add(`${MOVES} and ${COMPOSED}`, () => folds());
      media.add(`${MOVES} and ${WIDE} and ${FINE}`, () => tilt());

      // Trigger positions are measured once. When the page changes height (faces
      // arriving, a resize of its content) they are measured again, once it has settled.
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
    },
    { dependencies: [drifts] },
  );

  return null;
}
