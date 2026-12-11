import { expect, pastBoot, test } from "./fixtures";

/**
 * The field: one particle layer behind the whole page, drawn on the stage (the
 * page's one canvas) by a worker. It arrives after the page is readable, never
 * takes a pointer, and three.js never runs on the page's own thread.
 */

/** The stage. The basketball game draws on a 2D canvas of its own, inside its slot. */
const STAGE = "canvas[data-stage]";
const READY = 'canvas[data-stage="ready"]';

test.describe("the field", () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });

  test("the first HTML carries the name, and the stage as an empty element", async ({ request }) => {
    const html = await (await request.get("/")).text();
    expect(html).toContain("Sarmad Mir");
    expect(html).toMatch(/<canvas[^>]*data-stage="idle"/);
  });

  test("the stage is one canvas, behind everything and out of the pointer's way", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator(READY)).toHaveCount(1, { timeout: 15_000 });
    await expect(page.locator("canvas:not([data-game] canvas)")).toHaveCount(1);
    const stage = page.locator(STAGE);
    await expect(stage).toHaveAttribute("aria-hidden", "true");
    expect(await stage.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
    expect(await stage.evaluate((el) => getComputedStyle(el).zIndex)).toBe("0");
    // The hero's call to action is still the thing under the pointer.
    const cta = page.locator("#top").getByRole("link").first();
    const box = (await cta.boundingBox())!;
    const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("a")?.getAttribute("href") ?? null, [
      box.x + box.width / 2,
      box.y + box.height / 2,
    ]);
    expect(hit).toBe(await cta.getAttribute("href"));
  });

  test("three.js runs in a worker: no script on the page's own thread carries it", async ({ page }) => {
    const onPage: Promise<[string, boolean]>[] = [];
    const inWorker = new Set<string>();
    page.on("worker", (worker) => {
      // Turbopack names the worker's chunks in its URL.
      inWorker.add(new URL(worker.url()).pathname);
      const params = decodeURIComponent(worker.url().split("#params=")[1] ?? "");
      for (const match of params.matchAll(/"(\/_next\/static\/chunks\/[^"]+\.js)"/g)) inWorker.add(match[1]);
    });
    page.on("response", (response) => {
      if (!/\.js(\?|$)/.test(response.url())) return;
      const path = new URL(response.url()).pathname;
      onPage.push(response.text().then((body): [string, boolean] => [path, body.includes("WebGLRenderer")], (): [string, boolean] => [path, false]));
    });
    await page.goto("/");
    await expect(page.locator(READY)).toHaveCount(1, { timeout: 15_000 });
    expect(page.workers()).toHaveLength(1);
    const withThree = (await Promise.all(onPage)).filter(([, three]) => three).map(([path]) => path);
    expect(withThree.length).toBeGreaterThan(0);
    for (const path of withThree) expect(inWorker.has(path), `${path} carries three.js and was not loaded by the worker`).toBe(true);
  });

  test("where a worker cannot hold a canvas, the same stage draws on the page instead", async ({ page }) => {
    await page.addInitScript(() => {
      delete (HTMLCanvasElement.prototype as { transferControlToOffscreen?: unknown }).transferControlToOffscreen;
    });
    const problems: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(message.text());
    });
    page.on("pageerror", (error) => problems.push(error.message));
    await page.goto("/");
    await expect(page.locator(READY)).toHaveCount(1, { timeout: 15_000 });
    expect(page.workers()).toHaveLength(0);
    expect(problems).toEqual([]);
  });

  test("scrolling the whole page keeps one stage and logs nothing", async ({ page }) => {
    const problems: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(message.text());
    });
    page.on("pageerror", (error) => problems.push(error.message));
    await page.goto("/");
    await expect(page.locator(READY)).toHaveCount(1, { timeout: 15_000 });
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < height; y += 700) {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await page.waitForTimeout(60);
    }
    await expect(page.locator(STAGE)).toHaveCount(1);
    expect(problems).toEqual([]);
  });

  test("reduced motion: the stage still draws the field, at rest", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    await pastBoot(context);
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.locator(READY)).toHaveCount(1, { timeout: 15_000 });
    await context.close();
  });

  test("the formations have a stage to gather around before the games load", async ({ page }) => {
    await page.goto("/");
    for (const name of ["arc", "lattice"]) {
      const marker = page.locator(`[data-field="${name}"]`);
      await expect(marker).toHaveCount(1);
      const box = (await marker.boundingBox())!;
      expect(box.width).toBeGreaterThan(300);
      expect(box.height).toBeGreaterThan(200);
    }
  });
});
