"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useReducedMotion } from "@/lib/motion/useReducedMotion";
import { buildField, type FieldLayout, type Rect } from "./formations";
import { fieldSignals, onFieldRelayout } from "./signals";

// three, R3F and the scene arrive after the page has painted and gone quiet.
const FieldScene = dynamic(() => import("./FieldScene"), { ssr: false });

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

  const work = document.getElementById("work");
  const lanes = work && width >= 768 ? { anchor: pin ? pin.start : clamp(pageBox(work).y, 0, maxScroll) } : undefined;

  return {
    width,
    height,
    maxScroll,
    hero: { anchor: 0 },
    orbit: framed("[data-render]"),
    lanes,
    arc: framed('[data-field="arc"]'),
    lattice: framed('[data-field="lattice"]'),
    rest: { anchor: maxScroll },
    seams,
    pin,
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

/**
 * The field: the hero's object and the page's backdrop, fixed behind everything.
 * Nothing of it loads until the page is idle, so the name paints first. The
 * layout is measured from the page and measured again whenever the page
 * changes size, because every formation is placed against its section.
 */
export function Field() {
  const still = useReducedMotion();
  const colourKey = useSyncExternalStore(subscribeTheme, readColours, serverColours);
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
    // Fires once on observe, then whenever the page's size changes (fonts, the Work pin, a resize).
    const observer = new ResizeObserver(remeasure);
    observer.observe(document.body);
    window.addEventListener("resize", remeasure, { passive: true });
    const forget = onFieldRelayout(remeasure);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", remeasure);
      forget();
    };
  }, [idle]);

  const data = useMemo(() => (layoutKey ? buildField(JSON.parse(layoutKey) as FieldLayout) : null), [layoutKey]);
  const colours = useMemo(() => {
    const [far, near, live] = colourKey.split("|");
    return far && near && live ? { far, near, live } : null;
  }, [colourKey]);

  if (!data || !colours) return null;
  return <FieldScene data={data} colours={colours} still={still} />;
}
