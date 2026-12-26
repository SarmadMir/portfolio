"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { Glyph } from "@/components/Glyph";
import { Mark } from "@/components/Mark";
import { NAV, type NavId } from "@/config/site";
import { WORK } from "@/content/work";
import { MARK_APEX_S } from "@/lib/mark";
import { Flip } from "@/lib/motion/flip";
import { gsap } from "@/lib/motion/gsap";
import { prefersReducedMotion, useReducedMotion } from "@/lib/motion/useReducedMotion";
import { FLIP_PROPS, RESTING_APEX, bendMark, isTravelling, record, rebased, setLens, shellMotion, travelLens, type BarSnapshot, type LensBox } from "./motion";
import { currentSection, dockFor, isPastHero, keyTarget, lensTarget, smallBarShown, smallControlShown, type SectionTop } from "./taskbar-state";
import { WORK_WINDOW_EVENT } from "@/components/motion/work-window";

/** The frames' dividing line: the top bar from here up, the bottom bar below. */
const WIDE_QUERY = "(min-width: 768px)";
/** The resting bar's bottom edge: space-6 from the top, space-12 tall. */
const BAR_BOTTOM = 72;
/** How far down the viewport a section's top must be to count as the one in view. */
const PROBE = 0.4;

const SECTIONS = NAV.filter((item) => item.id !== "home") as readonly { id: SectionTop["id"]; anchor: string }[];

/** What a morph leaves inline on the bar, cleared when it ends so the classes own the geometry again. */
const MORPH_INLINE = "width,height,borderRadius,transform";

const isWide = () => window.matchMedia(WIDE_QUERY).matches;

// ── where the page is, read without effects ────────────────────────────────────

function subscribeScroll(onChange: () => void): () => void {
  window.addEventListener("scroll", onChange, { passive: true });
  window.addEventListener("resize", onChange, { passive: true });
  window.addEventListener(WORK_WINDOW_EVENT, onChange);
  return () => {
    window.removeEventListener("scroll", onChange);
    window.removeEventListener("resize", onChange);
    window.removeEventListener(WORK_WINDOW_EVENT, onChange);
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
  // While Work's strip travels, the choreography names the window in focus on the section.
  const workWindow = document.getElementById("work")?.dataset.current ?? "";
  return `${currentSection(tops, window.innerHeight * PROBE)}|${isPastHero({ heroBottom, barBottom: BAR_BOTTOM, wide })}|${workWindow}`;
}

const serverPlace = () => "home|false|";

// ── the taskbar ────────────────────────────────────────────────────────────────

/** The docked title as plain nodes: the leaving copy that slides out while the new one arrives. */
function dockGhost(dock: { eyebrow: string | null; title: string }): HTMLElement[] {
  const nodes: HTMLElement[] = [];
  if (dock.eyebrow) {
    const eyebrow = document.createElement("span");
    eyebrow.className = "type-label text-ink-2 uppercase";
    eyebrow.textContent = dock.eyebrow;
    nodes.push(eyebrow);
  }
  const title = document.createElement("span");
  title.className = "type-taskbar text-ink";
  title.textContent = dock.title;
  nodes.push(title);
  return nodes;
}

/**
 * The taskbar: five items (Home is the mark), the lens on the focused one.
 * Three shapes from one element: the resting bar at the top, the pill once the
 * hero has scrolled away, and the bottom bar under 768px, which never shrinks.
 *
 * Motion lives in effects and handlers, written to the elements and never
 * through React state: the lens travels between items, the bar and the pill
 * morph with Flip, the docked title swaps, the Home mark bends, and the bottom
 * bar (with the theme control) hides while the page moves down. Under reduced motion every one of them
 * lands on its end state.
 */
export function Taskbar() {
  const [place, pastHeroFlag, workWindow] = useSyncExternalStore(subscribeScroll, readPlace, serverPlace).split("|") as [NavId, string, string];
  const pastHero = pastHeroFlag === "true";
  const reduced = useReducedMotion();

  const [hovered, setHovered] = useState<NavId | null>(null);
  const [focused, setFocused] = useState<NavId | null>(null);
  const [inside, setInside] = useState(false);
  const [opened, setOpened] = useState(false);

  const collapsed = pastHero && !inside && focused === null && !opened;
  const target = lensTarget({ current: place, hovered, focused });
  // Only the travelling strip has a window in focus. Stacked (a narrow frame, reduced motion) the pill names the section.
  const dock = dockFor(place, WORK.find((work) => work.id === workWindow)?.title ?? null);

  const nav = useRef<HTMLElement>(null);
  const lens = useRef<HTMLSpanElement>(null);
  const dockEl = useRef<HTMLDivElement>(null);
  const dockLive = useRef<HTMLSpanElement>(null);
  const dockOut = useRef<HTMLSpanElement>(null);
  const chevron = useRef<HTMLButtonElement>(null);
  const markEl = useRef<SVGPathElement>(null);
  const apex = useRef({ apex: RESTING_APEX });
  /** The bar as Flip last recorded it at rest: where a morph starts from. */
  const resting = useRef<BarSnapshot | null>(null);
  const morph = useRef<ReturnType<typeof gsap.timeline> | null>(null);
  const firstRecord = useRef(0);
  const seen = useRef<{ collapsed: boolean; eyebrow: string | null; title: string } | null>(null);
  const lensSeen = useRef<{ target: NavId; collapsed: boolean } | null>(null);
  /** Where focus goes once the next render has made the place for it. */
  const pendingFocus = useRef<"chevron" | "item" | null>(null);

  // ── the morph: bar to pill and back, and the pill's width when its title changes ──
  const { eyebrow: dockEyebrow, title: dockTitle } = dock;
  useLayoutEffect(() => {
    const bar = nav.current;
    if (!bar) return;
    const before = seen.current;
    seen.current = { collapsed, eyebrow: dockEyebrow, title: dockTitle };
    const remember = () => {
      resting.current = record(bar);
    };
    const settle = () => {
      morph.current?.kill();
      morph.current = null;
      delete bar.dataset.morphing;
      gsap.set(bar, { clearProps: MORPH_INLINE });
    };

    const collapsedChanged = before !== null && before.collapsed !== collapsed;
    const titleChanged = before !== null && (before.title !== dockTitle || before.eyebrow !== dockEyebrow);
    const swapsTitle = titleChanged && collapsed && !collapsedChanged;
    if (!collapsedChanged && !swapsTitle) {
      if (morph.current) return;
      if (before !== null) remember();
      // The first record waits for a task of its own: measuring the bar here would force layout in the middle of hydration.
      else
        firstRecord.current = window.setTimeout(() => {
          if (!morph.current && !resting.current) remember();
        }, 0);
      return;
    }
    if (!isWide() || reduced || prefersReducedMotion() || !resting.current) {
      settle();
      remember();
      return;
    }

    // An interrupted morph reverses from where it is: record that, clear what it
    // left inline, and Flip measures the new end from the clean classes.
    let from = resting.current;
    if (morph.current) {
      from = record(bar);
      settle();
    }
    const motion = shellMotion();
    bar.dataset.morphing = "";
    // A timeline around Flip's own, so the morph ends (and its inline styles are cleared)
    // even when Flip finds nothing to move and returns an empty one.
    morph.current = gsap
      .timeline({
        onComplete: () => {
          settle();
          remember();
        },
      })
      .add(
        Flip.from(rebased(from), {
          duration: collapsedChanged ? motion.slow : motion.base,
          ease: collapsedChanged ? motion.spring : motion.standard,
          scale: false,
          props: FLIP_PROPS,
        }),
        0,
      );

    if (collapsedChanged) {
      const incoming = collapsed ? [dockEl.current] : [...bar.querySelectorAll("li:not(:first-child)"), lens.current];
      gsap.fromTo(incoming, { opacity: 0 }, { opacity: 1, duration: motion.slow, ease: motion.standard, clearProps: "opacity", overwrite: "auto" });
    } else if (before && dockLive.current && dockOut.current) {
      // The old title leaves upward, the new one arrives from below, both clipped by the pill.
      const out = dockOut.current;
      out.replaceChildren(...dockGhost(before));
      gsap.fromTo(
        out,
        { yPercent: 0, opacity: 1 },
        { yPercent: -100, opacity: 0, duration: motion.base, ease: motion.standard, overwrite: true, onComplete: () => out.replaceChildren() },
      );
      gsap.fromTo(
        dockLive.current,
        { yPercent: 100, opacity: 0 },
        { yPercent: 0, opacity: 1, duration: motion.base, ease: motion.standard, clearProps: "transform,opacity", overwrite: true },
      );
    }
  }, [collapsed, dockEyebrow, dockTitle, reduced]);

  useEffect(
    () => () => {
      window.clearTimeout(firstRecord.current);
      morph.current?.kill();
      morph.current = null;
    },
    [],
  );

  // ── the lens: the box of the item it is on, in the bar's own coordinates ──
  const measureLens = useCallback((): LensBox | null => {
    const bar = nav.current;
    const item = bar?.querySelector<HTMLElement>(`[data-item="${target}"]`);
    if (!bar || !item || item.offsetParent === null) return null;
    const from = bar.getBoundingClientRect();
    const to = item.getBoundingClientRect();
    const lensSize = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--lens-size"));
    return { x: to.left - from.left - bar.clientLeft, w: to.width, h: target === "home" ? to.height : lensSize };
  }, [target]);

  const placeLens = useCallback(() => {
    const glass = lens.current;
    const box = measureLens();
    if (glass && box) setLens(glass, box);
  }, [measureLens]);

  // It travels only when the target changes, never on first paint, on resize or when the pill opens.
  useLayoutEffect(() => {
    const glass = lens.current;
    const box = measureLens();
    if (!glass || !box) return;
    const before = lensSeen.current;
    lensSeen.current = { target, collapsed };
    const travels = before !== null && before.target !== target && !before.collapsed && !collapsed && !reduced && !prefersReducedMotion();
    if (travels) travelLens(glass, box, shellMotion(), placeLens);
    else setLens(glass, box);
  }, [target, collapsed, reduced, measureLens, placeLens]);

  // Labels change width when the fonts arrive, and the bar when the frame does.
  useEffect(() => {
    const bar = nav.current;
    if (!bar) return;
    const observer = new ResizeObserver(() => {
      if (!morph.current) resting.current = record(bar);
      if (lens.current && !isTravelling(lens.current)) placeLens();
    });
    observer.observe(bar);
    for (const item of bar.querySelectorAll("[data-item]")) observer.observe(item);
    return () => observer.disconnect();
  }, [placeLens]);

  // ── the bottom bar hides while the page moves down, and the theme control with it ──
  useEffect(() => {
    const bar = nav.current;
    if (!bar || reduced) return;
    // The theme control sits at the top right on its own (ThemeControl.tsx); on the small frame it leaves upwards as the bar leaves downwards,
    // and stays away at the bottom of the page (smallControlShown).
    const control = document.querySelector<HTMLElement>("[data-theme-control]");
    const riders = control ? [bar, control] : [bar];
    const wide = window.matchMedia(WIDE_QUERY);
    let barShown = true;
    let controlShown = true;
    let lastY = window.scrollY;
    const slide = (rider: HTMLElement, next: boolean, away: () => number) => {
      const motion = shellMotion();
      gsap.to(rider, { duration: motion.base, ease: motion.standard, overwrite: true, clearProps: next ? "transform" : "", y: next ? 0 : away() });
    };
    const showBar = (next: boolean) => {
      if (next === barShown) return;
      barShown = next;
      slide(bar, next, () => bar.offsetHeight + parseFloat(getComputedStyle(bar).bottom) + 4);
    };
    const showControl = (next: boolean) => {
      if (!control || next === controlShown) return;
      controlShown = next;
      slide(control, next, () => -(control.offsetHeight + parseFloat(getComputedStyle(control).top) + 4));
    };
    const focusIn = (rider: HTMLElement) => rider.matches(":focus-visible") || rider.querySelector(":focus-visible") !== null;
    const onScroll = () => {
      const y = window.scrollY;
      if (wide.matches) {
        lastY = y;
        return;
      }
      const max = document.documentElement.scrollHeight - window.innerHeight;
      showBar(smallBarShown({ shown: barShown, y, lastY, max, focusInside: riders.some(focusIn) }));
      if (control) showControl(smallControlShown({ shown: controlShown, y, lastY, max, focusInside: focusIn(control) }));
      lastY = y;
    };
    const onFocus = (event: Event) => {
      if (wide.matches || !(event.target as Element).matches(":focus-visible")) return;
      showBar(true);
      if (event.currentTarget === control) showControl(true);
    };
    const onFrame = () => {
      if (wide.matches && (!barShown || !controlShown)) {
        barShown = true;
        controlShown = true;
        gsap.set(riders, { clearProps: "transform" });
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    for (const rider of riders) rider.addEventListener("focusin", onFocus);
    wide.addEventListener("change", onFrame);
    return () => {
      window.removeEventListener("scroll", onScroll);
      for (const rider of riders) rider.removeEventListener("focusin", onFocus);
      wide.removeEventListener("change", onFrame);
      gsap.killTweensOf(riders, "y");
      // Whatever comes next (reduced motion, another page) starts from both in place.
      gsap.set(riders, { clearProps: "transform" });
    };
  }, [reduced]);

  // The chevron's opening ends when the visitor scrolls on.
  useEffect(() => {
    if (!opened) return;
    const close = () => setOpened(false);
    window.addEventListener("scroll", close, { passive: true, once: true });
    return () => window.removeEventListener("scroll", close);
  }, [opened]);

  // Focus that waits for the render that makes room for it: the chevron once the
  // pill is back, the item in view once the bar is open.
  useLayoutEffect(() => {
    const want = pendingFocus.current;
    if (!want) return;
    pendingFocus.current = null;
    if (want === "chevron" && collapsed) chevron.current?.focus({ preventScroll: true });
    if (want === "item" && !collapsed) nav.current?.querySelector<HTMLElement>(`[data-item="${place}"]`)?.focus({ preventScroll: true });
  });

  // ── the Home mark's bend ──
  const bend = (to: number, hover: boolean) => {
    const path = markEl.current;
    if (path && !prefersReducedMotion()) bendMark(path, apex.current, to, hover, shellMotion());
  };

  const leaveFocus = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setFocused(null);
  };

  const enterFocus = (event: FocusEvent<HTMLElement>) => {
    const id = (event.target.closest("[data-item]")?.getAttribute("data-item") as NavId | null | undefined) ?? null;
    if (id !== focused) setFocused(id);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === "Escape") {
      if (!pastHero || (!opened && focused === null)) return;
      event.preventDefault();
      pendingFocus.current = "chevron";
      setOpened(false);
      setFocused(null);
      return;
    }
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>("[data-item]")].filter((item) => item.offsetParent !== null);
    const next = keyTarget(event.key, items.indexOf(document.activeElement as HTMLElement), items.length);
    if (next === null) return;
    event.preventDefault();
    items[next]?.focus();
  };

  const home = {
    onPointerEnter: (event: PointerEvent<HTMLElement>) => {
      setHovered("home");
      if (event.pointerType !== "touch") bend(MARK_APEX_S, true);
    },
    onPointerLeave: (event: PointerEvent<HTMLElement>) => {
      if (!event.currentTarget.matches(":focus-visible")) bend(RESTING_APEX, false);
    },
    onFocus: (event: FocusEvent<HTMLElement>) => {
      if (event.currentTarget.matches(":focus-visible")) bend(MARK_APEX_S, true);
    },
    onBlur: (event: FocusEvent<HTMLElement>) => {
      if (!event.currentTarget.matches(":hover")) bend(RESTING_APEX, false);
    },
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
      onFocus={enterFocus}
      onBlur={leaveFocus}
      onKeyDown={onKeyDown}
      className="group frost fixed inset-x-3 bottom-[calc(var(--space-6)+env(safe-area-inset-bottom,0px))] z-(--z-taskbar) flex h-14 items-center rounded-lg p-1 pr-2 md:inset-x-0 md:top-6 md:bottom-auto md:mx-auto md:h-12 md:w-fit md:data-morphing:overflow-hidden md:data-[state=pill]:h-10 md:data-[state=pill]:gap-2 md:data-[state=pill]:rounded-pill md:data-[state=pill]:pr-4 md:data-[state=pill]:[--frost-shadow:var(--shadow-pill)]"
    >
      <span
        ref={lens}
        data-lens
        aria-hidden
        className="lens pointer-events-none absolute top-1/2 left-(--lens-x,var(--space-1)) h-(--lens-h,calc(var(--space-12))) w-(--lens-w,var(--space-12)) -translate-y-1/2 rounded-pill md:h-(--lens-h,var(--space-10)) md:w-(--lens-w,var(--space-10)) md:group-data-[state=pill]:hidden"
      />

      <ul className="relative flex h-full w-full items-center justify-between md:w-auto md:shrink-0 md:justify-start md:gap-1">
        {NAV.map((item) => {
          const current = item.id === place;
          const lensed = item.id === target;
          const shared = {
            href: `#${item.anchor}`,
            "data-item": item.id,
            "aria-current": current ? ("location" as const) : undefined,
          };
          return item.id === "home" ? (
            <li key={item.id}>
              <a
                {...shared}
                {...home}
                aria-label={item.label}
                className="slot flex size-12 items-center justify-center rounded-pill text-ink md:size-10 md:group-data-[state=pill]:size-8"
              >
                <Mark
                  pathRef={markEl}
                  className={`block size-4 transition-[scale] motion-reduce:transition-none ${lensed ? "scale-(--lens-magnify) md:group-data-[state=pill]:scale-none" : ""}`}
                />
              </a>
            </li>
          ) : (
            <li key={item.id} className="md:group-data-[state=pill]:hidden">
              <a
                {...shared}
                onPointerEnter={() => setHovered(item.id)}
                className={`type-taskbar flex h-12 items-center rounded-pill px-3 transition-colors md:h-10 ${
                  lensed ? "text-accent-text" : "text-ink-2 hover:text-ink"
                }`}
              >
                <span data-label className={`block transition-[scale] motion-reduce:transition-none ${lensed ? "scale-(--lens-magnify)" : ""}`}>
                  {item.label}
                </span>
              </a>
            </li>
          );
        })}
      </ul>

      <div ref={dockEl} data-dock className="relative hidden shrink-0 items-center gap-2 md:group-data-[state=pill]:flex">
        <span className="relative block overflow-clip">
          <span ref={dockLive} className="flex items-center gap-2">
            {dock.eyebrow ? (
              <span data-dock-eyebrow className="type-label text-ink-2 uppercase">
                {dock.eyebrow}
              </span>
            ) : null}
            <span data-dock-title className="type-taskbar text-ink">
              {dock.title}
            </span>
          </span>
          <span ref={dockOut} aria-hidden className="absolute inset-0 flex items-center gap-2" />
        </span>
        <button
          ref={chevron}
          type="button"
          aria-label="Open navigation"
          aria-expanded={false}
          onClick={(event) => {
            pendingFocus.current = event.detail === 0 ? "item" : null;
            setOpened(true);
          }}
          className="-m-2.5 flex size-11 items-center justify-center rounded-pill text-ink-2 transition-colors hover:text-ink"
        >
          <Glyph name="chevron" className="block size-4" />
        </button>
      </div>
    </nav>
  );
}
