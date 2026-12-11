// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DriverOptions } from "@/components/boot/driver";

vi.mock("@/lib/motion/gsap", () => ({ gsap: { ticker: { add: vi.fn(), remove: vi.fn() } } }));
vi.mock("@/lib/stage/client", () => ({ stage: { boot: vi.fn(), snapshot: () => ({ failed: false }) } }));
vi.mock("@/components/boot/arrive", () => ({ arrivalItems: () => [], holdItems: vi.fn(), arrive: vi.fn() }));
vi.mock("@/components/boot/rig", () => ({ advanceRig: vi.fn(), skipRig: vi.fn() }));
vi.mock("@/components/boot/framing", () => ({ faceRect: () => ({ x: 0, y: 0, w: 1, h: 1 }) }));
vi.mock("@/components/boot/loading", () => ({ stalled: () => false }));

const { startDriver } = await import("@/components/boot/driver");

const element = () => document.createElement("div");

function options(over: Partial<DriverOptions> = {}): DriverOptions {
  const rig = {
    cubies: [],
    turn: null,
    pose: { loaderShown: true, phase: "solving", enter: 0, camZ: 1 },
    sequence: { phase: "solving", done: 0 },
    config: { total: 12 },
  };
  return {
    run: { rig, mark: vi.fn(), progress: () => 0 },
    tokens: {},
    reduced: false,
    variant: "lab",
    elements: { root: element(), loader: element(), track: element(), fill: element(), state: element(), pct: element(), skip: element(), lift: element() },
    manual: () => null,
    homeSelector: "[data-home]",
    onStage: vi.fn(),
    ...over,
  } as unknown as DriverOptions;
}

/** The keydown listeners the driver has on the window right now. */
function keydownListeners() {
  const added = vi.spyOn(window, "addEventListener");
  const removed = vi.spyOn(window, "removeEventListener");
  return {
    live: () => {
      const on = added.mock.calls.filter(([type]) => type === "keydown").map(([, listener]) => listener);
      const off = removed.mock.calls.filter(([type]) => type === "keydown").map(([, listener]) => listener);
      return on.filter((listener) => !off.includes(listener)).length;
    },
  };
}

describe("the driver's keydown listener", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(document, "fonts", { value: { ready: new Promise(() => {}) }, configurable: true });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("is attached while the run is going", () => {
    const keys = keydownListeners();
    const driver = startDriver(options());
    expect(keys.live()).toBe(1);
    driver.dispose();
  });

  it("goes when the run is skipped, before anything unmounts", () => {
    const keys = keydownListeners();
    const driver = startDriver(options());
    driver.skip();
    vi.advanceTimersByTime(100);
    expect(keys.live()).toBe(0);
    driver.dispose();
  });

  it("goes when the run lands on its own", async () => {
    const keys = keydownListeners();
    const opts = options();
    const { gsap } = await import("@/lib/motion/gsap");
    const driver = startDriver(opts);
    (opts.run.rig.sequence as { phase: string }).phase = "landed";
    const tick = vi.mocked(gsap.ticker.add).mock.calls.at(-1)![0] as (time: number, delta: number) => void;
    tick(0, 16);
    vi.advanceTimersByTime(100);
    expect(keys.live()).toBe(0);
    driver.dispose();
  });

  it("goes on unmount too", () => {
    const keys = keydownListeners();
    startDriver(options()).dispose();
    expect(keys.live()).toBe(0);
  });
});
