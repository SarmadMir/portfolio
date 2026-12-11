import { expect, test } from "@playwright/test";

/**
 * Brief §9: route JS under 250 KB gzipped, excluding lazy 3D and game chunks.
 * Measured here because Lighthouse's script total cannot leave anything out:
 * it would count the stage's worker (three.js), which the page's own thread
 * never loads. What is counted: every script the page itself runs on a first
 * visit to / (the boot plays), up to the stage's first frame of the field, at
 * its size on the wire.
 */
const BUDGET = 250 * 1024;

test("route JS on / is inside the 250 KB budget, not counting the 3D worker or the games", async ({ page }) => {
  const inWorker = new Set<string>();
  page.on("worker", (worker) => {
    inWorker.add(new URL(worker.url()).pathname);
    const params = decodeURIComponent(worker.url().split("#params=")[1] ?? "");
    for (const match of params.matchAll(/"(\/_next\/static\/chunks\/[^"]+\.js)"/g)) inWorker.add(match[1]);
  });
  const sizes: Promise<[string, number]>[] = [];
  page.on("requestfinished", (request) => {
    if (request.resourceType() !== "script") return;
    const path = new URL(request.url()).pathname;
    sizes.push(request.sizes().then((size): [string, number] => [path, size.responseBodySize]));
  });

  await page.goto("/");
  await expect(page.locator('canvas[data-stage="ready"]')).toHaveCount(1, { timeout: 15_000 });
  await page.waitForLoadState("networkidle");

  // No game has been asked for: both are below the fold and load when their beat is near.
  await expect(page.locator('[data-game][data-loaded="true"]')).toHaveCount(0);

  const route = (await Promise.all(sizes)).filter(([path]) => !inWorker.has(path));
  const total = route.reduce((sum, [, size]) => sum + size, 0);
  const report = `route JS: ${(total / 1024).toFixed(1)} KB gz in ${route.length} scripts`;
  test.info().annotations.push({ type: "budget", description: report });
  console.log(report);
  expect(route.length).toBeGreaterThan(3);
  expect(inWorker.size).toBeGreaterThan(1);
  expect(total, report).toBeLessThanOrEqual(BUDGET);
});
