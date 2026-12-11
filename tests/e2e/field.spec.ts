import { expect, test } from "@playwright/test";

/**
 * The field: one particle layer behind the whole page, drawn on the shared
 * canvas. It arrives after the page is readable and never takes a pointer.
 */

/** The shared WebGL canvas. The basketball game draws on a 2D canvas of its own, inside its slot. */
const SHARED = "canvas:not([data-game] canvas)";

test.describe("the field", () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });

  test("the first HTML carries the name and no canvas", async ({ request }) => {
    const html = await (await request.get("/")).text();
    expect(html).toContain("Sarmad Mir");
    expect(html).not.toContain("<canvas");
  });

  test("the page ends with exactly one canvas, behind everything and out of the pointer's way", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator(SHARED)).toHaveCount(1, { timeout: 15_000 });
    const view = page.locator("[data-field-view]");
    await expect(view).toHaveAttribute("aria-hidden", "true");
    expect(await view.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
    // The hero's call to action is still the thing under the pointer.
    const cta = page.locator("#top").getByRole("link").first();
    const box = (await cta.boundingBox())!;
    const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("a")?.getAttribute("href") ?? null, [
      box.x + box.width / 2,
      box.y + box.height / 2,
    ]);
    expect(hit).toBe(await cta.getAttribute("href"));
  });

  test("scrolling the whole page keeps one canvas and logs nothing", async ({ page }) => {
    const problems: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(message.text());
    });
    page.on("pageerror", (error) => problems.push(error.message));
    await page.goto("/");
    await expect(page.locator(SHARED)).toHaveCount(1, { timeout: 15_000 });
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < height; y += 700) {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await page.waitForTimeout(60);
    }
    await expect(page.locator(SHARED)).toHaveCount(1);
    expect(problems).toEqual([]);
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
