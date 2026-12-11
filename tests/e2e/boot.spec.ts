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
    await expect(page.getByText("Loading", { exact: true })).toBeVisible();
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
      (window as unknown as { __phases: string[] }).__phases = phases;
      new MutationObserver(() => {
        const phase = document.querySelector("[data-boot-overlay]")?.getAttribute("data-phase");
        if (phase && phases.at(-1) !== phase) phases.push(phase);
      }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-phase"] });
    });
    await page.goto("/");
    await expect(html(page)).toHaveAttribute("data-boot", "done", { timeout: 120_000 });
    await expectLanded(page);
    // It went through the whole sequence, in order.
    const phases = await page.evaluate(() => (window as unknown as { __phases: string[] }).__phases);
    expect(phases.slice(0, 6)).toEqual(["solving", "hold", "bend", "settle", "square", "pass"]);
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
    // Painted long before the boot ended (the boot is several seconds).
    expect(last.start).toBeLessThan(landedAt - 3_000);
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
