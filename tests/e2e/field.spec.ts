import { expect, pastBoot, test, type Page } from "./fixtures";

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
      // Scrolled for real (the last stop is clamped to the page's end) before the next jump.
      await expect.poll(() => page.evaluate((top) => Math.abs(window.scrollY - Math.min(top, document.documentElement.scrollHeight - window.innerHeight)) < 2, y)).toBe(true);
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

/**
 * Counts the field's pixels in a screenshot taken with everything but the
 * stage hidden: whatever is not the ground's colour is then a particle.
 * Returns how many there are in the whole frame and how many of those fall
 * inside a block of reading text.
 */
async function fieldPixels(page: Page): Promise<{ anywhere: number; overText: number }> {
  const shot = (await page.screenshot()).toString("base64");
  return page.evaluate(async (png) => {
    const bytes = Uint8Array.from(atob(png), (character) => character.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    const { data, width, height } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    // The ground is the commonest colour by far.
    const tally = new Map<number, number>();
    for (let i = 0; i < data.length; i += 4) {
      const colour = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
      tally.set(colour, (tally.get(colour) ?? 0) + 1);
    }
    const ground = [...tally].sort((a, b) => b[1] - a[1])[0][0];
    const [r, g, b] = [ground >> 16, (ground >> 8) & 255, ground & 255];
    const blocks = [...document.querySelectorAll("[data-field-quiet]")]
      .map((element) => element.getBoundingClientRect())
      .filter((box) => box.width > 8 && box.height > 8);
    let anywhere = 0;
    let overText = 0;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4;
        if (Math.abs(data[i] - r) + Math.abs(data[i + 1] - g) + Math.abs(data[i + 2] - b) < 12) continue;
        anywhere += 1;
        if (blocks.some((box) => x >= box.left && x < box.right - 1 && y >= box.top && y < box.bottom - 1)) overText += 1;
      }
    }
    return { anywhere, overText };
  }, shot);
}

for (const frame of [
  { name: "375, light", viewport: { width: 375, height: 812 }, colorScheme: "light" as const },
  { name: "1440, dark", viewport: { width: 1440, height: 900 }, colorScheme: "dark" as const },
]) {
  test.describe(`the field and reading text: ${frame.name}`, () => {
    test.use({ viewport: frame.viewport, colorScheme: frame.colorScheme });

    test("no particle is drawn over a block of reading text, wherever the page is", async ({ page }) => {
      test.slow();
      await page.goto("/");
      await expect(page.locator(READY)).toHaveCount(1, { timeout: 15_000 });
      expect(await page.locator("[data-field-quiet]").count()).toBeGreaterThan(6);
      await page.addStyleTag({ content: "* { visibility: hidden !important } canvas[data-stage] { visibility: visible !important }" });

      const end = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
      const seen = { anywhere: 0, overText: 0 };
      for (let y = 0; y <= end; y += 420) {
        await page.evaluate((top) => window.scrollTo(0, top), y);
        // The worker draws a frame or two behind the page's scroll, so a frame taken at once can still show the
        // last stop. Take frames until the field has caught up with this one; if it never does, this fails.
        let pixels = { anywhere: 0, overText: 0 };
        await expect(async () => {
          pixels = await fieldPixels(page);
          expect(pixels.overText).toBe(0);
        }).toPass({ intervals: [50, 100, 250, 500], timeout: 5_000 });
        seen.anywhere += pixels.anywhere;
        seen.overText += pixels.overText;
      }
      // The field is there to be seen at all, so a clear block means something.
      expect(seen.anywhere).toBeGreaterThan(500);
      expect(seen.overText).toBe(0);
    });
  });
}

test.describe("the field belongs to the home page", () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });

  test("it leaves the stage when the home page is hidden: Home from the lab, then Back", async ({ page }) => {
    await page.goto("/lab");
    await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Home" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator(READY)).toHaveCount(1, { timeout: 15_000 });
    // The home page's particles are drawn.
    const hide = "* { visibility: hidden !important } canvas[data-stage] { visibility: visible !important }";
    const style = await page.addStyleTag({ content: hide });
    await expect.poll(async () => (await fieldPixels(page)).anywhere, { timeout: 10_000 }).toBeGreaterThan(100);
    await style.evaluate((element) => (element as Element).remove());

    await page.goBack();
    await expect(page).toHaveURL(/\/lab$/);
    await page.addStyleTag({ content: hide });
    await expect.poll(async () => (await fieldPixels(page)).anywhere, { timeout: 10_000 }).toBe(0);
  });
});
