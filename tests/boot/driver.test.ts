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

describe("the loader's writes", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(document, "fonts", { value: { ready: new Promise(() => {}) }, configurable: true });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("touch the page only when what the loader shows has changed, not on every frame", async () => {
    const opts = options();
    const counted = { text: 0, attribute: 0 };
    const { pct, state, track } = opts.elements as unknown as Record<"pct" | "state" | "track", HTMLElement>;
    for (const target of [pct, state]) {
      let value = "";
      Object.defineProperty(target, "textContent", {
        configurable: true,
        get: () => value,
        set: (next: string) => {
          counted.text += 1;
          value = next;
        },
      });
    }
    const setAttribute = track.setAttribute.bind(track);
    track.setAttribute = (name: string, value: string) => {
      counted.attribute += 1;
      setAttribute(name, value);
    };
    const { gsap } = await import("@/lib/motion/gsap");
    const driver = startDriver(opts);
    const tick = vi.mocked(gsap.ticker.add).mock.calls.at(-1)![0] as (time: number, delta: number) => void;
    tick(0, 16);
    const once = { ...counted };
    for (let frame = 1; frame <= 10; frame += 1) tick(frame * 16, 16);
    // The progress has not moved, so neither has anything the loader shows.
    expect(counted).toEqual(once);
    driver.dispose();
  });
});

describe("giving the page back", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(document, "fonts", { value: { ready: new Promise(() => {}) }, configurable: true });
  });
  afterEach(() => {
    document.body.replaceChildren();
    document.documentElement.removeAttribute("data-boot");
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /** A site run over a page with one block of content; it lands on its own. */
  async function landedRun() {
    const page = document.createElement("main");
    const opts = options({ variant: "site" });
    document.body.append(page, opts.elements.root as HTMLElement);
    const inertWhenDone: boolean[] = [];
    vi.mocked(opts.onStage).mockImplementation((stage) => {
      if (stage === "done") inertWhenDone.push(page.inert);
    });
    const { gsap } = await import("@/lib/motion/gsap");
    const driver = startDriver(opts);
    expect(page.inert).toBe(true);
    (opts.run.rig.sequence as { phase: string }).phase = "landed";
    const tick = vi.mocked(gsap.ticker.add).mock.calls.at(-1)![0] as (time: number, delta: number) => void;
    tick(0, 16);
    return { page, driver, inertWhenDone };
  }

  it("happens in a task of its own after the landing frame: releasing inert restyles the whole page", async () => {
    const { page, driver, inertWhenDone } = await landedRun();
    // The landing frames run (two animation frames), then the task after them.
    await vi.advanceTimersByTimeAsync(100);
    expect(document.documentElement.getAttribute("data-boot")).toBe("done");
    expect(inertWhenDone).toEqual([true]);
    expect(page.inert).toBe(false);
    driver.dispose();
  });

  it("still happens when the driver is disposed between the landing frame and that task", async () => {
    const page = document.createElement("main");
    const opts = options({ variant: "site" });
    document.body.append(page, opts.elements.root as HTMLElement);
    const { gsap } = await import("@/lib/motion/gsap");
    const driver = startDriver(opts);
    let inertAfterDispose: boolean | null = null;
    // The component unmounts as the landing frame reports "done", before the task after it runs.
    vi.mocked(opts.onStage).mockImplementation((stage) => {
      if (stage !== "done") return;
      driver.dispose();
      inertAfterDispose = page.inert;
    });
    (opts.run.rig.sequence as { phase: string }).phase = "landed";
    const tick = vi.mocked(gsap.ticker.add).mock.calls.at(-1)![0] as (time: number, delta: number) => void;
    tick(0, 16);
    await vi.advanceTimersByTimeAsync(100);
    expect(inertAfterDispose).toBe(false);
    expect(page.inert).toBe(false);
  });
});
