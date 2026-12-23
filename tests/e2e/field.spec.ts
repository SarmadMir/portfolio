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

  test("a relayout hands the stage the new field without taking the old one away first", async ({ page }) => {
    // Taking it away (field: null) unmounts the layer in the worker, which deletes and recompiles its shader.
    await page.addInitScript(() => {
      const told = { field: 0, none: 0 };
      (window as unknown as { __told: typeof told }).__told = told;
      const post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (this: Worker, message: unknown, ...rest: unknown[]) {
        const patch = (message as { type?: string; patch?: { field?: unknown } }).type === "state" ? (message as { patch: { field?: unknown } }).patch : undefined;
        if (patch && "field" in patch) told[patch.field ? "field" : "none"] += 1;
        return (post as (...args: unknown[]) => void).call(this, message, ...rest);
      } as typeof Worker.prototype.postMessage;
    });
    await page.goto("/");
    await expect(page.locator(READY)).toHaveCount(1, { timeout: 15_000 });
    const told = () => page.evaluate(() => ({ ...(window as unknown as { __told: { field: number; none: number } }).__told }));
    await expect.poll(async () => (await told()).field).toBeGreaterThan(0);
    const before = await told();
    await page.setViewportSize({ width: 1280, height: 860 });
    await expect.poll(async () => (await told()).field).toBeGreaterThan(before.field);
    expect((await told()).none).toBe(0);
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

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Counts the field's pixels in a screenshot taken with everything but the
 * stage hidden: whatever is not the ground's colour is then a particle.
 * Returns how many there are in the whole frame, how many of those fall
 * inside a block of reading text, and how many inside each named box.
 */
async function fieldPixels(page: Page, boxes: Record<string, Box> = {}): Promise<{ anywhere: number; overText: number; in: Record<string, number>; grid: number[] }> {
  const shot = (await page.screenshot()).toString("base64");
  return page.evaluate(async ([png, named, cells]) => {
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
    const counts: Record<string, number> = Object.fromEntries(Object.keys(named).map((name) => [name, 0]));
    const entries = Object.entries(named);
    const grid = new Array<number>(cells * cells).fill(0);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4;
        if (Math.abs(data[i] - r) + Math.abs(data[i + 1] - g) + Math.abs(data[i + 2] - b) < 12) continue;
        anywhere += 1;
        if (blocks.some((box) => x >= box.left && x < box.right - 1 && y >= box.top && y < box.bottom - 1)) overText += 1;
        for (const [name, box] of entries) if (x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h) counts[name] += 1;
        grid[Math.floor((y / height) * cells) * cells + Math.floor((x / width) * cells)] += 1;
      }
    }
    return { anywhere, overText, in: counts, grid };
  }, [shot, boxes, GRID] as const);
}

/** fieldPixels' grid is this many cells a side. */
const GRID = 12;

/** How far apart two frames are: the share of their pixels that would have to move to another cell of the grid. */
function apart(a: number[], b: number[]): number {
  const total = a.reduce((sum, n) => sum + n, 0) + b.reduce((sum, n) => sum + n, 0);
  return total === 0 ? 0 : a.reduce((sum, n, i) => sum + Math.abs(n - b[i]), 0) / total;
}

/**
 * Scrolls to `top` and returns the field once the stage has drawn it there.
 * The stage draws in a worker, and a loaded machine (every spec drawing WebGL
 * in software) can leave it some frames behind the page, so a fixed wait can
 * catch the frame from before the scroll. A move this size changes the frame
 * far more than the particles' own breathing does, so it waits for that, or
 * for a few seconds where the field rightly holds still (Work's pin).
 */
async function scrollAndDraw(page: Page, top: number, boxes: Record<string, Box> = {}): ReturnType<typeof fieldPixels> {
  const before = (await fieldPixels(page)).grid;
  const from = await page.evaluate(() => window.scrollY);
  await page.evaluate((y) => window.scrollTo(0, y), top);
  const to = await page.evaluate(() => window.scrollY);
  if (Math.abs(to - from) >= 40) {
    const until = Date.now() + 3_000;
    while (Date.now() < until && apart((await fieldPixels(page)).grid, before) < 0.08) await page.waitForTimeout(100);
  }
  await page.waitForTimeout(250);
  return fieldPixels(page, boxes);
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

/**
 * Leaving the hero, the camera travels forward through its field: the
 * particles part from the drift band's centre of mass and leave by the
 * frame's edges, instead of being carried up the screen with the page.
 * Each frame names boxes on the screen and, for points of the hero's exit,
 * the most each may hold as a share of what it holds at rest. `centre` is
 * round the band's centre (where buildField finds it); the others are where
 * a page scroll would carry the band.
 */
const HIDE_ALL_BUT_STAGE = "* { visibility: hidden !important } canvas[data-stage] { visibility: visible !important }";

async function heroExit(page: Page): Promise<(share: number, boxes?: Record<string, Box>) => ReturnType<typeof fieldPixels>> {
  await page.goto("/");
  await expect(page.locator(READY)).toHaveCount(1, { timeout: 15_000 });
  // The field is built again once the fonts have changed the page's size: wait for that one to be drawn.
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: HIDE_ALL_BUT_STAGE });
  await expect.poll(async () => (await fieldPixels(page)).anywhere, { timeout: 10_000 }).toBeGreaterThan(400);
  await page.waitForTimeout(600);
  const height = await page.locator("#top").evaluate((hero) => (hero as HTMLElement).offsetHeight);
  return (share, boxes) => scrollAndDraw(page, Math.round(height * share), boxes);
}

const PASS_1440 = {
  centre: { x: 930, y: 414, w: 160, h: 160 },
  // Above the band's centre and left of it: where its lower half would be carried.
  lower: { x: 640, y: 420, w: 320, h: 160 },
  upper: { x: 0, y: 0, w: 1440, h: 420 },
};

for (const frame of [
  {
    name: "1440, dark",
    viewport: { width: 1440, height: 900 },
    boxes: PASS_1440,
    checks: [
      { share: 0.25, box: "centre", most: 0.5, says: "the band opens round its centre" },
      { share: 0.25, box: "lower", most: 1, says: "its lower half is not carried up through its centre" },
      { share: 0.45, box: "upper", most: 0.5, says: "nothing is carried up the screen" },
    ],
  },
  {
    name: "375, dark",
    viewport: { width: 375, height: 812 },
    boxes: { centre: { x: 114, y: 104, w: 160, h: 160 }, top: { x: 0, y: 0, w: 375, h: 100 } },
    // The band sits high on the small frame: its upper half parts out through the top edge, where a
    // page scroll would pile the whole band (two and a half times the rest count by a quarter of the way).
    checks: [
      { share: 0.25, box: "top", most: 1, says: "nothing is carried up the screen" },
      { share: 0.25, box: "centre", most: 0.5, says: "the band opens round its centre" },
    ],
  },
]) {
  test.describe(`leaving the hero: ${frame.name}`, () => {
    test.use({ viewport: frame.viewport, colorScheme: "dark" });

    test("the camera passes through the band: it parts round its centre and nothing is carried up with the page", async ({ page }) => {
      test.slow();
      const at = await heroExit(page);
      const rest = await at(0, frame.boxes);
      for (const { box } of frame.checks) expect(rest.in[box], `the band is in ${box} at rest`).toBeGreaterThan(40);
      for (const { share, box, most, says } of frame.checks) {
        const now = await at(share, frame.boxes);
        expect(now.in[box], `${says} (${box}, at ${share * 100}% of the exit)`).toBeLessThanOrEqual(rest.in[box] * most);
      }
    });

    test("no particle crosses reading text at any point of the pass", async ({ page }) => {
      test.slow();
      const at = await heroExit(page);
      let anywhere = 0;
      for (let step = 0; step <= 10; step += 1) {
        const pixels = await at(step / 10);
        expect(pixels.overText, `at ${step * 10}% of the hero's exit`).toBe(0);
        anywhere += pixels.anywhere;
      }
      expect(anywhere).toBeGreaterThan(500);
    });
  });
}

test.describe("leaving the hero and coming back", () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });

  test("is scrubbed by the scroll: back at the top, the field is as it was at rest", async ({ page }) => {
    test.slow();
    const at = await heroExit(page);
    const rest = await at(0, PASS_1440);
    // Out past the band (and short of the seam between the hero and About, which gathers at mid-height later).
    const away = await at(0.45, PASS_1440);
    expect(away.in.upper).toBeLessThan(rest.in.upper * 0.5);
    await at(0.2);
    const back = await at(0, PASS_1440);
    // The particles breathe a pixel or two on their own, so the counts match closely rather than exactly.
    expect(Math.abs(back.anywhere - rest.anywhere)).toBeLessThan(rest.anywhere * 0.1);
    for (const box of ["centre", "lower", "upper"] as const) {
      expect(Math.abs(back.in[box] - rest.in[box]), box).toBeLessThan(Math.max(16, rest.in[box] * 0.15));
    }
  });

  test("reduced motion: none of it; the band is carried up with the page", async ({ browser }) => {
    test.slow();
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark", reducedMotion: "reduce" });
    await pastBoot(context);
    const page = await context.newPage();
    const at = await heroExit(page);
    const rest = await at(0, PASS_1440);
    const later = await at(0.25, PASS_1440);
    // Nothing parts: the band is carried up with the page, like the rest of the field under reduced motion.
    expect(later.in.lower).toBeGreaterThan(rest.in.lower * 1.5);
    const back = await at(0);
    expect(Math.abs(back.anywhere - rest.anywhere)).toBeLessThan(rest.anywhere * 0.05);
    await context.close();
  });

  test("reduced motion: no drift; the field is carried with the page as if printed on it", async ({ browser }) => {
    test.slow();
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark", reducedMotion: "reduce" });
    await pastBoot(context);
    const page = await context.newPage();
    await heroExit(page);
    const shift = 240;
    const rest = (await page.screenshot()).toString("base64");
    await scrollAndDraw(page, shift);
    await page.waitForTimeout(400);
    const moved = (await page.screenshot()).toString("base64");
    // What is now at a row was `shift` rows lower at rest: with no parallax every particle moved exactly as far as the page.
    const mismatch = await page.evaluate(
      async ([a, b, dy]) => {
        const read = async (png: string) => {
          const bytes = Uint8Array.from(atob(png), (character) => character.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
          const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
          context.drawImage(bitmap, 0, 0);
          return context.getImageData(0, 0, bitmap.width, bitmap.height);
        };
        const [before, after] = [await read(a), await read(b)];
        const { width, height } = before;
        // The ground is the commonest colour by far.
        const tally = new Map<number, number>();
        for (let i = 0; i < before.data.length; i += 4) {
          const colour = (before.data[i] << 16) | (before.data[i + 1] << 8) | before.data[i + 2];
          tally.set(colour, (tally.get(colour) ?? 0) + 1);
        }
        const common = [...tally].sort((p, q) => q[1] - p[1])[0][0];
        const ground = [common >> 16, (common >> 8) & 255, common & 255];
        const lit = (data: Uint8ClampedArray, i: number) => Math.abs(data[i] - ground[0]) + Math.abs(data[i + 1] - ground[1]) + Math.abs(data[i + 2] - ground[2]) >= 12;
        let particles = 0;
        let misplaced = 0;
        for (let y = 0; y < height - dy; y += 1) {
          for (let x = 0; x < width; x += 1) {
            const [was, is] = [lit(before.data, ((y + dy) * width + x) * 4), lit(after.data, (y * width + x) * 4)];
            if (was || is) particles += 1;
            if (was !== is) misplaced += 1;
          }
        }
        return { particles, share: misplaced / Math.max(1, particles) };
      },
      [rest, moved, shift] as const,
    );
    expect(mismatch.particles).toBeGreaterThan(400);
    expect(mismatch.share).toBeLessThan(0.1);
    await context.close();
  });
});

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
