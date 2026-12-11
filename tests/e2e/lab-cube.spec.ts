import { expect, test, type Page } from "./fixtures";

/**
 * /lab/cube: the harness for the same <Boot> the site mounts. Replay, a theme
 * toggle, and a slider that drives the load by hand.
 */

// Each run draws WebGL in software here: one at a time keeps them honest about real time.
test.describe.configure({ mode: "serial" });

const slider = (page: Page) => page.getByRole("slider", { name: "Load" });
const status = (page: Page) => page.locator("[data-boot-status]");
const overlay = (page: Page) => page.locator("[data-boot-overlay]");
const replay = (page: Page) => page.getByRole("button", { name: "Replay" });

/** Holds the load at 0 by hand and starts a fresh run: the scrambled cube, waiting. */
async function holdAtZero(page: Page) {
  await slider(page).fill("0");
  await replay(page).click();
  await expect(status(page)).toHaveText("turn 0 of 12");
}

async function expectLanded(page: Page) {
  await expect(status(page)).toHaveText("landed", { timeout: 25_000 });
  await expect(overlay(page)).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-boot", /.+/);
  // The stage is the page's one canvas: it stays, and goes back behind the page.
  await expect(page.locator("canvas")).toHaveCount(1);
  await expect.poll(() => page.locator("canvas").evaluate((element) => getComputedStyle(element).zIndex)).toBe("0");
}

test("is a noindex lab page with its title", async ({ page }) => {
  await page.goto("/lab/cube");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Cube");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
});

test.describe("full motion", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("plays on load, on the stage (the one canvas), and lands", async ({ page }) => {
    await page.goto("/lab/cube");
    await expect(overlay(page)).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(1);
    await expectLanded(page);
  });

  test("the slider drives the turns, and turns back when it falls", async ({ page }) => {
    await page.goto("/lab/cube");
    await holdAtZero(page);
    await slider(page).fill("50");
    await expect(status(page)).toHaveText("turn 6 of 12", { timeout: 20_000 });
    await slider(page).fill("10");
    await expect(status(page)).toHaveText("turn 1 of 12", { timeout: 20_000 });
    await expect(page.locator("html")).toHaveAttribute("data-boot", "running");
    await expect(page.locator("canvas")).toHaveCount(1);
  });

  test("the cube waits at 100 only for the last turn: the slider at 100 plays it through and lands", async ({ page }) => {
    await page.goto("/lab/cube");
    await holdAtZero(page);
    await slider(page).fill("100");
    await expectLanded(page);
  });

  test("the slider moves in whole steps from the keyboard", async ({ page }) => {
    await page.goto("/lab/cube");
    await holdAtZero(page);
    await slider(page).focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(slider(page)).toHaveValue("2");
    await expect(slider(page)).toHaveAttribute("aria-valuetext", "2 percent");
  });

  test("Replay starts over from the scrambled cube and lands again", async ({ page }) => {
    await page.goto("/lab/cube");
    await expectLanded(page);
    await replay(page).click();
    await expect(overlay(page)).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(1);
    await expectLanded(page);
  });

  test("the theme toggle starts a new run in the other theme", async ({ page }) => {
    await page.goto("/lab/cube");
    await expectLanded(page);
    const before = await page.locator("html").getAttribute("data-theme");
    await page.getByRole("button", { name: /^(Light|Dark)$/ }).click();
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", before ?? "");
    await expect(overlay(page)).toBeVisible();
    await expectLanded(page);
  });

  test("Skip lands on the end state with the mark in the harness's Home slot", async ({ page }) => {
    await page.goto("/lab/cube");
    await holdAtZero(page);
    await page.keyboard.press("Escape");
    await expectLanded(page);
    await expect(page.locator("[data-lab-home] svg")).toBeVisible();
  });
});

test.describe("reduced motion", () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

  test("shows the solved cube and the bar, then cross-fades; nothing turns", async ({ page }) => {
    await page.goto("/lab/cube");
    await slider(page).fill("0");
    await replay(page).click();
    await expect(status(page)).toHaveText("loading");
    await expect(page.getByRole("progressbar", { name: "Loading" })).toBeVisible();
    await slider(page).fill("100");
    await expect(page.locator("html")).toHaveAttribute("data-boot", "fading");
    await expectLanded(page);
  });
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("plays and lands at 375", async ({ page }) => {
    await page.goto("/lab/cube");
    await expect(page.locator("canvas")).toHaveCount(1);
    await expectLanded(page);
  });
});
