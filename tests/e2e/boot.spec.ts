import { expect, test, type Page } from "@playwright/test";

/**
 * The boot on `/`. These specs import from @playwright/test, not ./fixtures,
 * so each one is a first visit.
 */

// Each run draws WebGL in software here: one at a time keeps them honest about real time.
test.describe.configure({ mode: "serial" });

const veil = (page: Page) => page.locator("[data-boot-veil]");
const overlay = (page: Page) => page.locator("[data-boot-overlay]");
const skipButton = (page: Page) => page.getByRole("button", { name: /^Skip/ });
const html = (page: Page) => page.locator("html");

/** The end state every way out of the boot must reach. */
async function expectLanded(page: Page) {
  await expect(html(page)).toHaveAttribute("data-boot", "done", { timeout: 15_000 });
  await expect(veil(page)).toBeHidden();
  await expect(overlay(page)).toHaveCount(0);
  const name = page.getByRole("heading", { level: 1 });
  await expect(name).toBeVisible();
  await expect.poll(() => name.evaluate((element) => getComputedStyle(element).opacity)).toBe("1");
  await expect(page.locator('[data-item="home"] svg')).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(1);
  // The canvas is back behind the page.
  await expect
    .poll(() => page.locator("[data-boot-canvas]").evaluate((element) => getComputedStyle(element).zIndex))
    .toBe("0");
}

test.describe("a first visit", () => {
  test("shows the veil over the page, then the loader, then Skip", async ({ page }) => {
    await page.goto("/");
    await expect(veil(page)).toBeVisible();
    const box = await veil(page).boundingBox();
    const viewport = page.viewportSize()!;
    expect(box).toMatchObject({ x: 0, y: 0, width: viewport.width, height: viewport.height });
    await expect(page.getByRole("progressbar", { name: "Loading" })).toBeVisible();
    // Its label reads Loading until everything is in, which on a fast machine is a few frames.
    await expect(page.locator("[data-boot-overlay] [aria-live]")).toHaveText(/^(Loading|Ready)$/);
    await expect(html(page)).toHaveAttribute("data-boot", "running");
    // Skip arrives after 800 ms.
    await expect(skipButton(page)).toHaveAttribute("data-shown", "true");
    // The cube is on the one shared canvas, raised above the veil while the boot runs.
    await expect(page.locator("canvas")).toHaveCount(1);
    await expect.poll(() => page.locator("[data-boot-canvas]").evaluate((element) => getComputedStyle(element).zIndex)).toBe("50");
  });

  test("Skip lands on the page", async ({ page }) => {
    await page.goto("/");
    await skipButton(page).click();
    await expectLanded(page);
  });

  test("Esc lands on the page", async ({ page }) => {
    await page.goto("/");
    await expect(overlay(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expectLanded(page);
  });

  test("a pointerdown anywhere lands on the page", async ({ page }) => {
    await page.goto("/");
    await expect(overlay(page)).toBeVisible();
    await page.mouse.click(200, 200);
    await expectLanded(page);
  });

  test("a full run lands by itself, with no console errors", async ({ page }) => {
    // A run advances at most 64 ms per frame, so a starved machine (other specs drawing WebGL in software) plays it slower than real time.
    test.setTimeout(150_000);
    const problems: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(message.text());
    });
    page.on("pageerror", (error) => problems.push(error.message));
    // The shortest stage lasts a quarter of a second: each change of phase is recorded in the page, so none is missed.
    await page.addInitScript(() => {
      const phases: string[] = [];
      const turns: number[] = [];
      Object.assign(window, { __phases: phases, __turns: turns });
      new MutationObserver(() => {
        const overlay = document.querySelector("[data-boot-overlay]");
        const phase = overlay?.getAttribute("data-phase");
        if (phase && phases.at(-1) !== phase) phases.push(phase);
        const done = Number(overlay?.getAttribute("data-done") ?? NaN);
        if (!Number.isNaN(done) && turns.at(-1) !== done) turns.push(done);
      }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-phase", "data-done"] });
    });
    await page.goto("/");
    await expect(html(page)).toHaveAttribute("data-boot", "done", { timeout: 120_000 });
    await expectLanded(page);
    // It went through the whole sequence, in order.
    const { phases, turns } = await page.evaluate(() => {
      const record = window as unknown as { __phases: string[]; __turns: number[] };
      return { phases: record.__phases, turns: record.__turns };
    });
    expect(phases.slice(0, 6)).toEqual(["solving", "hold", "bend", "settle", "square", "pass"]);
    // Two turns, one at a time: with the stages after the solve fixed by the tokens, that is what keeps it under 4 s.
    expect(turns).toEqual([0, 1, 2]);
    expect(problems).toEqual([]);
  });

  test("the hero's items arrive after the veil goes", async ({ page }) => {
    await page.goto("/");
    await skipButton(page).click();
    await expect(html(page)).toHaveAttribute("data-boot", "done");
    await expect(html(page)).toHaveAttribute("data-arrived", "");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // The stagger has finished and cleared itself: nothing is left inline.
    await expect.poll(() => page.locator("[data-arrive]").first().evaluate((element) => element.getAttribute("style") ?? "")).not.toContain("opacity");
  });
});

test.describe("while the boot runs", () => {
  test("the page behind it cannot be reached: Skip is the only stop, and the page is given back on landing", async ({ page }) => {
    await page.goto("/");
    await expect(html(page)).toHaveAttribute("data-boot", "running");
    const behind = () =>
      page.evaluate(() => ["main", 'nav[aria-label="Primary"]'].map((selector) => document.querySelector(selector)?.closest("[inert]") !== null));
    await expect.poll(behind).toEqual([true, true]);
    await page.keyboard.press("Tab");
    await expect(skipButton(page)).toBeFocused();
    await page.keyboard.press("Tab");
    // Nothing else takes focus: it is still on Skip, or has left the page for the browser's own controls.
    expect(await page.evaluate(() => document.activeElement === document.body || document.activeElement?.closest("[data-boot-overlay]") !== null)).toBe(true);

    await page.keyboard.press("Escape");
    await expectLanded(page);
    await expect(page.locator("[inert]")).toHaveCount(0);
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement?.closest('main, nav[aria-label="Primary"], a, button') !== null)).toBe(true);
  });
});

test.describe("landing", () => {
  test("the landing frame restyles the boot's own elements, not the page: the page is given back in a task of its own", async ({ page }) => {
    // Counted in elements, not milliseconds, so it holds on any machine. A whole-page restyle in the frame that
    // lands is a long task; with a short boot it falls inside the window Lighthouse measures blocking time in.
    await page.addInitScript(() => {
      new MutationObserver(() => {
        if (document.documentElement.dataset.boot === "done" && !performance.getEntriesByName("boot-done").length) performance.mark("boot-done");
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-boot"] });
    });
    const browser = page.context().browser()!;
    await browser.startTracing(page, { categories: ["toplevel", "devtools.timeline", "disabled-by-default-devtools.timeline", "blink.user_timing"] });
    await page.goto("/");
    await expect(html(page)).toHaveAttribute("data-boot", "done", { timeout: 30_000 });
    await expect(page.locator("[inert]")).toHaveCount(0);
    const total = await page.evaluate(() => document.querySelectorAll("*").length);
    const trace = JSON.parse((await browser.stopTracing()).toString()) as { traceEvents: TraceEvent[] };
    type TraceEvent = { name: string; ph: string; ts: number; dur?: number; pid: number; tid: number; args?: { elementCount?: number } };
    const events = trace.traceEvents;
    const mark = events.find((event) => event.name === "boot-done")!;
    expect(mark).toBeTruthy();
    const onMain = (event: TraceEvent) => event.pid === mark.pid && event.tid === mark.tid;
    const task = events.find(
      (event) => onMain(event) && event.ph === "X" && /RunTask/.test(event.name) && event.ts <= mark.ts && mark.ts <= event.ts + (event.dur ?? 0),
    )!;
    expect(task).toBeTruthy();
    const restyled = events
      .filter((event) => onMain(event) && event.name === "UpdateLayoutTree" && event.ts >= task.ts && event.ts <= task.ts + (task.dur ?? 0))
      .reduce((sum, event) => sum + (event.args?.elementCount ?? 0), 0);
    expect(restyled, `elements restyled in the landing task, of ${total}`).toBeLessThan(total / 4);
  });
});

test.describe("when something the boot needs is missing", () => {
  test("session storage refused: the boot still lands, and the page works", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "sessionStorage", {
        configurable: true,
        get() {
          throw new DOMException("Access is denied for this document.", "SecurityError");
        },
      });
    });
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(error.message));
    await page.goto("/");
    await expect(overlay(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expectLanded(page);
    // The page is in use: the taskbar takes the visitor to a section.
    await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Contact", exact: true }).click();
    await expect(page.locator("#contact")).toBeInViewport();
    expect(problems).toEqual([]);
  });

  test("a worker that holds a canvas but has no WebGL (Safari 16): the stage is drawn on the page instead", async ({ page }) => {
    // Find the stage's worker script, then serve it with WebGL taken away inside the worker only.
    await page.goto("/");
    await expect.poll(() => page.workers().length).toBe(1);
    // The worker's own URL carries its chunk list after a #; the request for its script does not.
    const workerScript = page.workers()[0].url().split("#")[0];
    let served = 0;
    await page.route(workerScript, async (route) => {
      served += 1;
      const response = await route.fetch();
      const stub =
        "{const real=OffscreenCanvas.prototype.getContext;OffscreenCanvas.prototype.getContext=function(kind,...rest){return /webgl/.test(kind)?null:real.call(this,kind,...rest)}}\n";
      await route.fulfill({ response, body: stub + (await response.text()) });
    });
    // The first run may have landed by now (it is under 4 s) and marked the session: the reload must be a first visit too.
    await page.evaluate(() => sessionStorage.clear());
    await page.reload();
    await expect(html(page)).toHaveAttribute("data-boot", "running");
    await expect.poll(() => served).toBe(1);
    // The renderer started again on the page and drew: the load completes, which it cannot without the cube's frame.
    await expect(page.locator("canvas")).toHaveAttribute("data-stage", "ready", { timeout: 15_000 });
    await expect(page.locator("canvas")).toHaveCount(1);
    await expect(page.getByRole("progressbar", { name: "Loading" })).toHaveAttribute("aria-valuenow", "100", { timeout: 15_000 });
    await page.keyboard.press("Escape");
    await expectLanded(page);
  });

  test("no WebGL in the worker or on the page (no GPU, no software fallback): three never tries, and the boot lets go", async ({ page }) => {
    // Find the stage's worker script, then serve it with WebGL taken away inside the worker; take it away on the page too.
    await page.goto("/");
    await expect.poll(() => page.workers().length).toBe(1);
    const workerScript = page.workers()[0].url().split("#")[0];
    await page.route(workerScript, async (route) => {
      const response = await route.fetch();
      const stub =
        "{const real=OffscreenCanvas.prototype.getContext;OffscreenCanvas.prototype.getContext=function(kind,...rest){return /webgl/.test(kind)?null:real.call(this,kind,...rest)}}\n";
      await route.fulfill({ response, body: stub + (await response.text()) });
    });
    await page.addInitScript(() => {
      const real = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        return /webgl/.test(kind) ? null : (real as (...args: unknown[]) => unknown).call(this, kind, ...rest);
      } as typeof real;
    });
    // three logs an error each time it fails to make its renderer, in the worker and on the page.
    const problems: string[] = [];
    const listen = (message: { type(): string; text(): string }) => {
      if (message.type() === "error") problems.push(message.text());
    };
    page.on("console", listen);
    page.on("worker", (worker) => worker.on("console", listen));
    page.on("pageerror", (error) => problems.push(error.message));
    await page.evaluate(() => sessionStorage.clear());
    await page.reload();
    await expect(html(page)).toHaveAttribute("data-boot", "done", { timeout: 8_000 });
    await expect(page.locator("canvas")).toHaveAttribute("data-stage", "failed");
    await expectLanded(page);
    expect(problems).toEqual([]);
  });

  test("nothing can draw: the page does not wait behind the veil", async ({ page }) => {
    await page.addInitScript(() => {
      delete (HTMLCanvasElement.prototype as { transferControlToOffscreen?: unknown }).transferControlToOffscreen;
      const real = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        return /webgl/.test(kind) ? null : (real as (...args: unknown[]) => unknown).call(this, kind, ...rest);
      } as typeof real;
    });
    await page.goto("/");
    // Without a frame from the cube the load cannot finish, so only giving up lands this soon (the stall limit is 20 s).
    await expect(html(page)).toHaveAttribute("data-boot", "done", { timeout: 8_000 });
    await expect(page.locator("canvas")).toHaveAttribute("data-stage", "failed");
    await expectLanded(page);
  });
});

test.describe("later loads in the same session", () => {
  test("show no veil and no cube; the hero is simply there", async ({ page }) => {
    await page.goto("/");
    await skipButton(page).click();
    await expectLanded(page);

    let sawVeil = false;
    await page.exposeFunction("__veilSeen", () => (sawVeil = true));
    await page.addInitScript(() => {
      const look = () => {
        const veil = document.querySelector("[data-boot-veil]");
        if (veil && getComputedStyle(veil).display !== "none") (window as unknown as { __veilSeen: () => void }).__veilSeen();
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await page.reload();
    await expect(html(page)).toHaveAttribute("data-boot", "done");
    await expect(veil(page)).toBeHidden();
    await expect(overlay(page)).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(sawVeil).toBe(false);
  });
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("shows the bar, then the one cross-fade to the page; the cube never turns", async ({ page }) => {
    const phases = new Set<string>();
    const boots = new Set<string>();
    await page.goto("/");
    await expect(page.getByRole("progressbar", { name: "Loading" })).toBeVisible();
    await expect
      .poll(
        async () => {
          const state = await page.evaluate(() => ({
            phase: document.querySelector("[data-boot-overlay]")?.getAttribute("data-phase") ?? null,
            boot: document.documentElement.getAttribute("data-boot") ?? "",
          }));
          if (state.phase) phases.add(state.phase);
          const boot = state.boot;
          boots.add(boot);
          return boot;
        },
        { timeout: 20_000, intervals: [16] },
      )
      .toBe("done");
    expect([...phases].sort()).toEqual(expect.arrayContaining(["solving"]));
    for (const never of ["hold", "bend", "settle", "square", "pass"]) expect(phases.has(never), never).toBe(false);
    expect(boots.has("fading")).toBe(true);
    await expectLanded(page);
  });
});

test.describe("the name is the LCP", () => {
  test("the h1 is painted under the veil from the first paint and stays the largest contentful paint", async ({ page }) => {
    await page.addInitScript(() => {
      const entries: { tag: string; text: string; start: number }[] = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as PerformanceEntry[] & { element?: Element }[]) {
          const element = (entry as unknown as { element?: Element }).element;
          entries.push({ tag: element?.tagName ?? "", text: element?.textContent ?? "", start: entry.startTime });
        }
      }).observe({ type: "largest-contentful-paint", buffered: true });
      Object.assign(window, { __lcp: entries });
    });
    await page.goto("/");
    await expect(overlay(page)).toBeVisible();
    await expect(html(page)).toHaveAttribute("data-boot", "done", { timeout: 40_000 });
    const landedAt = await page.evaluate(() => performance.now());
    const entries = await page.evaluate(() => (window as unknown as { __lcp: { tag: string; text: string; start: number }[] }).__lcp);
    expect(entries.length).toBeGreaterThan(0);
    const last = entries.at(-1)!;
    expect(last.tag).toBe("H1");
    expect(last.text).toBe("Sarmad Mir");
    // Painted long before the boot ended (its last turn and stages alone take 3.12 s after the load).
    expect(last.start).toBeLessThan(landedAt - 2_500);
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the veil does not cover the page and the name is visible", async ({ page }) => {
    await page.goto("/");
    await expect(veil(page)).toBeHidden();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.getByRole("heading", { level: 1 }).evaluate((element) => getComputedStyle(element).opacity)).toBe("1");
  });
});
