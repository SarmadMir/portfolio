"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type FocusEvent } from "react";
import { Glyph } from "@/components/Glyph";
import { Mark } from "@/components/Mark";
import { NAV, type NavId } from "@/config/site";
import { WORK } from "@/content/work";
import { currentSection, dockFor, isPastHero, lensTarget, type SectionTop } from "./taskbar-state";

/** The frames' dividing line: the top bar from here up, the bottom bar below. */
const WIDE_QUERY = "(min-width: 768px)";
/** The resting bar's bottom edge: space-6 from the top, space-12 tall. */
const BAR_BOTTOM = 72;
/** How far down the viewport a section's top must be to count as the one in view. */
const PROBE = 0.4;

const SECTIONS = NAV.filter((item) => item.id !== "home") as readonly { id: SectionTop["id"]; anchor: string }[];

// ── where the page is, read without effects ────────────────────────────────────

function subscribeScroll(onChange: () => void): () => void {
  window.addEventListener("scroll", onChange, { passive: true });
  window.addEventListener("resize", onChange, { passive: true });
  return () => {
    window.removeEventListener("scroll", onChange);
    window.removeEventListener("resize", onChange);
  };
}

/** "<section in view>|<past the hero>": a string, so React re-renders only when it changes. */
function readPlace(): string {
  const tops = SECTIONS.map(({ id, anchor }) => ({
    id,
    top: document.getElementById(anchor)?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY,
  }));
  const heroBottom = document.getElementById("top")?.getBoundingClientRect().bottom ?? Number.POSITIVE_INFINITY;
  const wide = window.matchMedia(WIDE_QUERY).matches;
  return `${currentSection(tops, window.innerHeight * PROBE)}|${isPastHero({ heroBottom, barBottom: BAR_BOTTOM, wide })}`;
}

const serverPlace = () => "home|false";

// ── the taskbar ────────────────────────────────────────────────────────────────

/**
 * The taskbar: five items (Home is the mark), the lens on the focused one.
 * Three shapes from one element: the resting bar at the top, the pill once the
 * hero has scrolled away, and the bottom bar under 768px, which never shrinks.
 * This is the static build: the lens and the pill change at once; step 4 of
 * the build gives them their travel and morph.
 */
export function Taskbar() {
  const [place, pastHeroFlag] = useSyncExternalStore(subscribeScroll, readPlace, serverPlace).split("|") as [NavId, string];
  const pastHero = pastHeroFlag === "true";

  const [hovered, setHovered] = useState<NavId | null>(null);
  const [focused, setFocused] = useState<NavId | null>(null);
  const [inside, setInside] = useState(false);
  const [opened, setOpened] = useState(false);

  const collapsed = pastHero && !inside && focused === null && !opened;
  const target = lensTarget({ current: place, hovered, focused });
  const dock = dockFor(place, WORK[0]?.title ?? null);

  const nav = useRef<HTMLElement>(null);
  const lens = useRef<HTMLSpanElement>(null);

  // The lens takes the box of the item it is on: the item's width, lens-size tall
  // (the whole slot on Home). Written to the element, never through React state.
  const placeLens = useCallback(() => {
    const bar = nav.current;
    const glass = lens.current;
    const item = bar?.querySelector<HTMLElement>(`[data-item="${target}"]`);
    if (!bar || !glass || !item || item.offsetParent === null) return;
    const from = bar.getBoundingClientRect();
    const to = item.getBoundingClientRect();
    glass.style.setProperty("--lens-x", `${to.left - from.left - bar.clientLeft}px`);
    glass.style.setProperty("--lens-w", `${to.width}px`);
    glass.style.setProperty("--lens-h", target === "home" ? `${to.height}px` : "var(--lens-size)");
  }, [target]);

  useLayoutEffect(placeLens, [placeLens, collapsed]);

  // Labels change width when the fonts arrive, and the bar when the frame does.
  useEffect(() => {
    const bar = nav.current;
    if (!bar) return;
    const observer = new ResizeObserver(placeLens);
    observer.observe(bar);
    for (const item of bar.querySelectorAll("[data-item]")) observer.observe(item);
    return () => observer.disconnect();
  }, [placeLens]);

  // The chevron's opening ends when the visitor scrolls on.
  useEffect(() => {
    if (!opened) return;
    const close = () => setOpened(false);
    window.addEventListener("scroll", close, { passive: true, once: true });
    return () => window.removeEventListener("scroll", close);
  }, [opened]);

  const leaveFocus = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setFocused(null);
  };

  return (
    <nav
      ref={nav}
      aria-label="Primary"
      data-taskbar
      data-state={collapsed ? "pill" : "bar"}
      onPointerEnter={() => setInside(true)}
      onPointerLeave={() => {
        setInside(false);
        setHovered(null);
      }}
      onBlur={leaveFocus}
      className="group frost fixed inset-x-3 bottom-[calc(var(--space-6)+env(safe-area-inset-bottom,0px))] z-(--z-taskbar) flex h-14 items-center rounded-lg p-1 pr-2 md:inset-x-auto md:top-6 md:bottom-auto md:left-1/2 md:h-12 md:-translate-x-1/2 md:data-[state=pill]:h-10 md:data-[state=pill]:gap-2 md:data-[state=pill]:rounded-pill md:data-[state=pill]:pr-4 md:data-[state=pill]:[--frost-shadow:var(--shadow-pill)]"
    >
      <span
        ref={lens}
        data-lens
        aria-hidden
        className="lens pointer-events-none absolute top-1/2 left-(--lens-x,var(--space-1)) h-(--lens-h,calc(var(--space-12))) w-(--lens-w,var(--space-12)) -translate-y-1/2 rounded-pill md:h-(--lens-h,var(--space-10)) md:w-(--lens-w,var(--space-10)) md:group-data-[state=pill]:hidden"
      />

      <ul className="relative flex h-full w-full items-center justify-between md:w-auto md:justify-start md:gap-1">
        {NAV.map((item) => {
          const current = item.id === place;
          const lensed = item.id === target;
          const shared = {
            href: `/#${item.anchor}`,
            "data-item": item.id,
            "aria-current": current ? ("location" as const) : undefined,
            onPointerEnter: () => setHovered(item.id),
            onFocus: () => setFocused(item.id),
          };
          return item.id === "home" ? (
            <li key={item.id}>
              <a
                {...shared}
                aria-label={item.label}
                className="slot flex size-12 items-center justify-center rounded-pill text-ink md:size-10 md:group-data-[state=pill]:size-8"
              >
                <Mark className={`block size-4 ${lensed ? "scale-(--lens-magnify) md:group-data-[state=pill]:scale-none" : ""}`} />
              </a>
            </li>
          ) : (
            <li key={item.id} className="md:group-data-[state=pill]:hidden">
              <a
                {...shared}
                className={`type-taskbar flex h-12 items-center rounded-pill px-3 transition-colors md:h-10 ${
                  lensed ? "text-accent-text" : "text-ink-2 hover:text-ink"
                }`}
              >
                <span data-label className={`block ${lensed ? "scale-(--lens-magnify)" : ""}`}>
                  {item.label}
                </span>
              </a>
            </li>
          );
        })}
      </ul>

      <div data-dock className="relative hidden items-center gap-2 md:group-data-[state=pill]:flex">
        {dock.eyebrow ? (
          <span data-dock-eyebrow className="type-label text-ink-3 uppercase">
            {dock.eyebrow}
          </span>
        ) : null}
        <span data-dock-title className="type-taskbar text-ink">
          {dock.title}
        </span>
        <button
          type="button"
          aria-label="Open navigation"
          aria-expanded={false}
          onClick={() => setOpened(true)}
          className="flex size-6 items-center justify-center rounded-pill text-ink-2 transition-colors hover:text-ink"
        >
          <Glyph name="chevron" className="block size-4" />
        </button>
      </div>
    </nav>
  );
}
