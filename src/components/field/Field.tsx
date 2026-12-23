"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { HERO_FALL } from "@/components/motion/hero-fall";
import { prefersReducedMotion, REDUCED_MOTION_QUERY } from "@/lib/motion/useReducedMotion";
import { stage } from "@/lib/stage/client";
import { buildField, type FieldLayout, type Rect } from "./formations";
import { fieldSignals, onFieldRelayout } from "./signals";

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * An element's box in page coordinates, from layout alone: transforms are left
 * out, so a section mid-parallax measures where it rests.
 */
function pageBox(element: HTMLElement): Rect {
  let x = 0;
  let y = 0;
  for (let node: HTMLElement | null = element; node; node = node.offsetParent as HTMLElement | null) {
    x += node.offsetLeft;
    y += node.offsetTop;
  }
  return { x, y, w: element.offsetWidth, h: element.offsetHeight };
}

/** Reads the page: where each formation's section is, and so where its particles belong. */
function measure(): FieldLayout {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - height);
  const pin = fieldSignals.pin;

  // A formation that frames an element is aligned when that element is centred in the viewport.
  const framed = (selector: string): { anchor: number; rect: Rect } | undefined => {
    const element = document.querySelector<HTMLElement>(selector);
    if (!element) return undefined;
    const box = pageBox(element);
    if (box.w === 0 || box.h === 0) return undefined;
    const anchor = clamp(box.y + box.h / 2 - height / 2, 0, maxScroll);
    return { anchor, rect: { x: box.x, y: box.y - anchor, w: box.w, h: box.h } };
  };

  // A seam for every gap between two sections, aligned when the gap is at mid-height.
  const sections = [...document.querySelectorAll<HTMLElement>("[data-section]")].map(pageBox);
  const seams = sections.slice(1).map((next, index) => {
    const previous = sections[index];
    return { anchor: clamp((previous.y + previous.h + next.y) / 2 - height / 2, 0, maxScroll) };
  });

  // Lanes only where Work is a strip: stacked windows have nothing sideways to follow.
  const work = document.getElementById("work");
  const track = work?.querySelector("[data-work-track]");
  const strip = track ? getComputedStyle(track).flexDirection === "row" : false;
  const lanes = work && strip ? { anchor: pin ? pin.start : clamp(pageBox(work).y, 0, maxScroll) } : undefined;

  // Reading text: the field keeps clear of every block that says it is one. The hero's words
  // fall behind as the page leaves them (from 768px, with motion), so their block covers the whole fall.
  const words = document.getElementById("hero-name")?.parentElement;
  const falls = width >= 768 && !prefersReducedMotion();
  const quiet = [...document.querySelectorAll<HTMLElement>("[data-field-quiet]")].map((element) => {
    const box = pageBox(element);
    return element === words && falls ? { ...box, h: box.h + height * HERO_FALL } : box;
  });

  // The camera passes through the hero's field while the hero scrolls away.
  const hero = document.getElementById("top");

  return {
    width,
    height,
    maxScroll,
    hero: { anchor: 0, exit: hero?.offsetHeight || height },
    orbit: framed("[data-render]"),
    lanes,
    arc: framed('[data-field="arc"]'),
    lattice: framed('[data-field="lattice"]'),
    rest: { anchor: maxScroll },
    seams,
    pin,
    quiet,
  };
}

function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}
/** "far|near|live": the three field tokens as the theme resolves them. */
function readColours() {
  const style = getComputedStyle(document.documentElement);
  return ["--field-far", "--field-near", "--field-live"].map((name) => style.getPropertyValue(name).trim()).join("|");
}
const serverColours = () => "";

const readReady = () => stage.snapshot().ready;
const serverReady = () => false;

/**
 * The field: the hero's object and the page's backdrop, fixed behind everything.
 * This is its page side: it measures where each formation belongs, builds the
 * particles as data, and hands them to the stage, which draws them (see
 * FieldLayer). Nothing happens until the page is idle, so the name paints
 * first. The layout is measured again whenever the page changes size, because
 * every formation is placed against its section.
 */
export function Field() {
  const colourKey = useSyncExternalStore(subscribeTheme, readColours, serverColours);
  const ready = useSyncExternalStore(stage.subscribe, readReady, serverReady);
  const [layoutKey, setLayoutKey] = useState<string | null>(null);
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    const whenIdle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 200));
    const cancelIdle = window.cancelIdleCallback ?? window.clearTimeout;
    const handle = whenIdle(() => setIdle(true), { timeout: 2000 });
    return () => cancelIdle(handle);
  }, []);

  useEffect(() => {
    if (!idle) return;
    let frame = 0;
    const remeasure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setLayoutKey(JSON.stringify(measure())));
    };
    // Fires once on observe, then whenever the page's size changes (fonts, a resize).
    const observer = new ResizeObserver(remeasure);
    observer.observe(document.body);
    window.addEventListener("resize", remeasure, { passive: true });
    // The hero's words fall only with motion, so the quiet block over them follows the setting.
    const motion = window.matchMedia(REDUCED_MOTION_QUERY);
    motion.addEventListener("change", remeasure);
    const forget = onFieldRelayout(remeasure);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", remeasure);
      motion.removeEventListener("change", remeasure);
      forget();
    };
  }, [idle]);

  const data = useMemo(() => (layoutKey ? buildField(JSON.parse(layoutKey) as FieldLayout) : null), [layoutKey]);

  // A new layout replaces the field in place: taking it away first would unmount the layer in the
  // worker between the two messages, and delete and recompile its shader on every relayout.
  useEffect(() => {
    if (data) stage.set({ field: data });
  }, [data]);
  // The field is the home page's. The stage is the whole app's, so when this page goes (or is hidden
  // by a navigation, which keeps it mounted but runs this cleanup) the particles go with it.
  useEffect(() => () => stage.set({ field: null }), []);

  useEffect(() => {
    const [far, near, live] = colourKey.split("|");
    if (far && near && live) stage.set({ colours: { far, near, live } });
  }, [colourKey]);

  // The boot counts the field's first frame as one of the things it waited for.
  useEffect(() => {
    fieldSignals.ready = ready;
  }, [ready]);

  return null;
}
