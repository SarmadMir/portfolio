"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Mark } from "@/components/Mark";
import { useReducedMotion } from "@/lib/motion/useReducedMotion";
import { readMotionTokens } from "@/lib/motion/motion-tokens";
import { stage as canvas } from "@/lib/stage/client";
import { startDriver, type BootInfo, type Driver, type OverlayElements } from "./driver";
import { readPalette } from "./palette";
import { createRun, newSeed, type BootRun } from "./run";
import { BOOT_ATTRIBUTE } from "./session";

/** The Home slot's mark, which the boot's mark lands on. */
export const HOME_MARK = '[data-item="home"] svg';

export interface BootProps {
  /** "site": the real boot, once per session. "lab": the harness, played again whenever runId changes. */
  variant?: "site" | "lab";
  /** The harness plays again when this changes. */
  runId?: number;
  /** The harness drives the load by hand: a ref holding 0–100, or null to use the real loading. */
  manual?: RefObject<number | null>;
  onInfo?: (info: BootInfo) => void;
  /** Where the mark lands. */
  homeSelector?: string;
}

type Stage = "running" | "landing" | "done";

const subscribeNone = () => () => {};
const readMounted = () => true;
const readNotMounted = () => false;

/** The overlay's elements once every one of them is mounted, or null. */
function present(elements: { [Name in keyof OverlayElements]: OverlayElements[Name] | null }): OverlayElements | null {
  for (const element of Object.values(elements)) if (!element) return null;
  return elements as OverlayElements;
}

/** The site boots on a first visit; the harness always does. */
function readWanted(variant: "site" | "lab"): boolean {
  return variant === "lab" || document.documentElement.getAttribute(BOOT_ATTRIBUTE) !== "done";
}

/**
 * The boot sequence. Renders, in the page's tree, the veil that covers the
 * page (in the server's HTML, so a first visit never shows the hero before
 * the cube), and on the client the overlay (loader, Skip, the mark that
 * flies to Home) in a portal at the body, above the canvas. The cube itself
 * is drawn by the stage (the page's one canvas, in a worker): this component
 * asks for it while a run is on. Everything that moves is the driver's
 * (driver.ts); this component only decides whether a run exists and which
 * parts of it are up.
 */
export function Boot({ variant = "site", runId = 0, manual, onInfo, homeSelector = HOME_MARK }: BootProps) {
  const mounted = useSyncExternalStore(subscribeNone, readMounted, readNotMounted);
  const wanted = useSyncExternalStore(subscribeNone, () => readWanted(variant), readNotMounted);
  const reduced = useReducedMotion();
  const active = mounted && wanted;

  const key = `${runId}:${reduced ? "reduced" : "full"}`;
  const [reached, setReached] = useState<{ key: string; stage: Stage } | null>(null);
  const stage: Stage = reached?.key === key ? reached.stage : "running";

  // The run is built in a task of its own, after hydration's: it reads the theme's computed style and
  // scrambles and solves a cube, and none of that should lengthen the task that makes the page respond.
  // The veil is in the server's HTML, so the page is covered while this waits its turn.
  const [built, setBuilt] = useState<{ key: string; run: BootRun } | null>(null);
  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => {
      const style = getComputedStyle(document.documentElement);
      const { clientWidth, clientHeight } = document.documentElement;
      const run = createRun({
        seed: newSeed(),
        motion: reduced ? "reduced" : "full",
        tokens: readMotionTokens(style),
        aspect: clientHeight > 0 ? clientWidth / clientHeight : 1,
        palette: readPalette(style),
      });
      setBuilt({ key, run });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [active, key, reduced]);
  // A new run id or motion setting is a new run: the one built for the last key is not this one's.
  const run = active && built?.key === key ? built.run : null;

  const root = useRef<HTMLDivElement>(null);
  const loader = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLDivElement>(null);
  const state = useRef<HTMLSpanElement>(null);
  const pct = useRef<HTMLSpanElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  const lift = useRef<HTMLDivElement>(null);
  const driver = useRef<Driver | null>(null);
  const latest = useRef({ onInfo, manual, homeSelector });
  useEffect(() => {
    latest.current = { onInfo, manual, homeSelector };
  });

  // The cube is on the stage for as long as the run needs it. The stage starts its renderer at once
  // (not at idle) and reports back what it has loaded, which is part of the boot's real progress.
  const cubeUp = run !== null && stage === "running";
  useEffect(() => {
    if (!run || !cubeUp) return;
    const forget = canvas.onBoot((report) => run.mark(report));
    canvas.set({ boot: { palette: run.palette } });
    return () => {
      forget();
      canvas.set({ boot: null });
    };
  }, [run, cubeUp]);

  const overlayUp = run !== null && stage !== "done";
  useEffect(() => {
    if (!run || !overlayUp) return;
    const elements = present({
      root: root.current,
      loader: loader.current,
      track: track.current,
      fill: fill.current,
      state: state.current,
      pct: pct.current,
      skip: skip.current,
      lift: lift.current,
    });
    if (!elements) return;

    // In a task of its own, after hydration's: starting writes state on <html> and takes the page out of
    // reach, which restyles the whole document, and that should not lengthen the task that hydrates it.
    let started: Driver | null = null;
    const timer = window.setTimeout(() => {
      started = startDriver({
        run,
        tokens: run.rig.tokens,
        reduced: run.motion === "reduced",
        variant,
        elements,
        manual: () => latest.current.manual?.current ?? null,
        homeSelector: latest.current.homeSelector,
        onStage: (next) => setReached({ key, stage: next }),
        onInfo: (info) => latest.current.onInfo?.(info),
      });
      driver.current = started;
    }, 0);
    return () => {
      window.clearTimeout(timer);
      started?.dispose();
      driver.current = null;
    };
    // overlayUp changes only when the run ends, which must not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, variant, key]);

  return (
    <>
      {/* In the server's HTML: the page is covered from the first paint. The hero's name is painted under it (it stays the LCP). */}
      <div data-boot-veil={variant} aria-hidden className="fixed inset-0 z-(--z-scrim) bg-ground" />
      {run && overlayUp
        ? createPortal(
            <div
              ref={root}
              data-boot-overlay
              data-phase="solving"
              onPointerDown={(event) => {
                if (event.target !== skip.current) driver.current?.skip();
              }}
              className="fixed inset-0 z-(--z-boot) cursor-pointer touch-none"
            >
              <div aria-hidden className="grain absolute inset-0" />
              <div
                ref={loader}
                data-shown="true"
                className="t-base pointer-events-none absolute bottom-[calc(14vh+env(safe-area-inset-bottom,0px))] left-1/2 flex w-[min(320px,calc(100%-32px))] -translate-x-1/2 flex-col gap-3 opacity-0 transition-opacity data-[shown=true]:opacity-100"
              >
                <div
                  ref={track}
                  role="progressbar"
                  aria-label="Loading"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={0}
                  className="relative h-0.5 bg-line"
                >
                  <div ref={fill} className="absolute inset-y-0 left-0 w-0 bg-accent" />
                </div>
                <div className="type-label flex justify-between text-ink-2 uppercase tabular-nums">
                  <span ref={state} aria-live="polite">
                    Loading
                  </span>
                  <span ref={pct} aria-hidden>
                    0%
                  </span>
                </div>
              </div>
              <button
                ref={skip}
                type="button"
                data-shown="false"
                onClick={() => driver.current?.skip()}
                className="t-base type-label absolute right-[max(var(--space-6),env(safe-area-inset-right,0px))] bottom-[calc(var(--space-6)+env(safe-area-inset-bottom,0px))] px-2 py-3 text-ink-3 uppercase opacity-0 transition-opacity focus-visible:opacity-100 data-[shown=true]:opacity-100"
              >
                Skip · Esc
              </button>
              <div ref={lift} aria-hidden className="pointer-events-none fixed top-0 left-0 hidden origin-top-left overflow-visible text-ink">
                <Mark className="block size-full overflow-visible" />
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
