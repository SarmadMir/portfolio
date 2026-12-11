import { describe, expect, it } from "vitest";
import { LENIS_OPTIONS, connectLenis, yieldToFocus } from "@/lib/motion/lenis";

function fakes() {
  const scrollHandlers = new Set<() => void>();
  const tickers = new Set<(time: number) => void>();
  const rafCalls: number[] = [];
  const lagSmoothing: number[][] = [];
  const lenis = {
    on: (_event: "scroll", handler: () => void) => {
      scrollHandlers.add(handler);
      return () => void scrollHandlers.delete(handler);
    },
    raf: (time: number) => void rafCalls.push(time),
  };
  const ticker = {
    add: (callback: (time: number) => void) => void tickers.add(callback),
    remove: (callback: (time: number) => void) => void tickers.delete(callback),
    lagSmoothing: (...args: number[]) => void lagSmoothing.push(args),
  };
  return { lenis, ticker, scrollHandlers, tickers, rafCalls, lagSmoothing };
}

describe("connectLenis", () => {
  it("updates ScrollTrigger on every Lenis scroll event", () => {
    const { lenis, ticker, scrollHandlers } = fakes();
    const update = () => {};
    connectLenis(lenis, ticker, update);
    expect([...scrollHandlers]).toEqual([update]);
  });

  it("steps Lenis from the GSAP ticker, in milliseconds", () => {
    const { lenis, ticker, tickers, rafCalls } = fakes();
    connectLenis(lenis, ticker, () => {});
    expect(tickers.size).toBe(1);
    for (const tick of tickers) tick(1.5);
    expect(rafCalls).toEqual([1500]);
  });

  it("turns off lag smoothing so scrubbed timelines never jump", () => {
    const { lenis, ticker, lagSmoothing } = fakes();
    connectLenis(lenis, ticker, () => {});
    expect(lagSmoothing).toEqual([[0]]);
  });

  it("disconnects cleanly: no ticker callback, no scroll listener, GSAP's default lag smoothing back", () => {
    const { lenis, ticker, scrollHandlers, tickers, lagSmoothing } = fakes();
    const disconnect = connectLenis(lenis, ticker, () => {});
    disconnect();
    expect(tickers.size).toBe(0);
    expect(scrollHandlers.size).toBe(0);
    expect(lagSmoothing.at(-1)).toEqual([500, 33]);
  });
});

describe("LENIS_OPTIONS", () => {
  it("leaves the frame loop to the GSAP ticker (one scroll runtime, one rAF)", () => {
    expect(LENIS_OPTIONS.autoRaf).toBe(false);
  });

  it("carries in-page links, so the taskbar and the CTAs scroll through the same runtime", () => {
    expect(LENIS_OPTIONS.anchors).toBe(true);
  });
});

describe("yieldToFocus", () => {
  const lenisIn = (isScrolling: boolean | "native" | "smooth", isStopped = false) => {
    const calls: string[] = [];
    return { lenis: { isScrolling, isStopped, stop: () => void calls.push("stop"), start: () => void calls.push("start") }, calls };
  };

  it("stops Lenis's own animation when focus moves, so the browser's scroll to the focused element stands", () => {
    const root = new EventTarget();
    const { lenis, calls } = lenisIn("smooth");
    yieldToFocus(lenis, root);
    root.dispatchEvent(new Event("focusin"));
    expect(calls).toEqual(["stop", "start"]);
  });

  it("leaves Lenis alone when it is not animating", () => {
    const root = new EventTarget();
    for (const state of [false, "native"] as const) {
      const { lenis, calls } = lenisIn(state);
      const stop = yieldToFocus(lenis, root);
      root.dispatchEvent(new Event("focusin"));
      expect(calls, String(state)).toEqual([]);
      stop();
    }
  });

  it("leaves a Lenis that something else has stopped stopped", () => {
    const root = new EventTarget();
    const { lenis, calls } = lenisIn("smooth", true);
    yieldToFocus(lenis, root);
    root.dispatchEvent(new Event("focusin"));
    expect(calls).toEqual([]);
  });

  it("listens in the capture phase, before anything that starts a new scroll for the same focus", () => {
    const added: [string, boolean | AddEventListenerOptions | undefined][] = [];
    const spy = { addEventListener: (type: string, _: unknown, options?: boolean | AddEventListenerOptions) => void added.push([type, options]), removeEventListener: () => {} };
    yieldToFocus(lenisIn("smooth").lenis, spy as unknown as EventTarget);
    expect(added).toEqual([["focusin", { capture: true }]]);
  });

  it("stops listening when disconnected", () => {
    const root = new EventTarget();
    const { lenis, calls } = lenisIn("smooth");
    yieldToFocus(lenis, root)();
    root.dispatchEvent(new Event("focusin"));
    expect(calls).toEqual([]);
  });
});
