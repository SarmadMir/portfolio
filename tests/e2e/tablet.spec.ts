import { expect, pastBoot, test, type Page } from "./fixtures";

/**
 * Between the two drawn frames. The system is drawn at 1440 and at 375; this is
 * what the page does in between. From 768 the bar is at the top, and every
 * section is still one column, at the width of the page. From 1024 the wide
 * compositions begin: two columns, and Work's strip with its travel.
 */

const box = (page: Page, selector: string) =>
  page.evaluate((query) => {
    const rect = document.querySelector(query)!.getBoundingClientRect();
    return { x: Math.round(rect.left), y: Math.round(rect.top), right: Math.round(rect.right), bottom: Math.round(rect.bottom), w: Math.round(rect.width), h: Math.round(rect.height) };
  }, selector);
const pageWidth = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);

for (const width of [768, 820, 1023]) {
  test.describe(`${width}, at rest`, () => {
    test.use({ viewport: { width, height: 1024 }, colorScheme: "dark", reducedMotion: "reduce" });

    test("nothing is wider than the page", async ({ page }) => {
      await page.goto("/");
      expect(await pageWidth(page)).toBe(width);
    });

    test("About is one column: the render, then the words, each as wide as the page allows", async ({ page }) => {
      await page.goto("/");
      const render = await box(page, "[data-render]");
      const words = await box(page, "[data-render] + div");
      expect(render.x).toBe(64);
      expect(render.w).toBe(width - 128);
      expect(words.x).toBe(64);
      expect(words.y).toBeGreaterThan(render.bottom);
      expect((await box(page, "[data-signature]")).right).toBeLessThanOrEqual(width - 64);
      // The clip and Listening follow the same rule.
      expect((await box(page, "[data-listening]")).y).toBeGreaterThan((await box(page, "[data-clip]")).bottom);
    });

    test("Work stacks: each window is as wide as the page allows and shows its capture; nothing is held", async ({ page }) => {
      await page.goto("/");
      const first = await box(page, "[data-window='input2pdf']");
      const second = await box(page, "[data-window='tabdeep']");
      expect(first.w).toBe(width - 128);
      expect(second.y).toBeGreaterThan(first.bottom);
      expect((await box(page, "[data-window='input2pdf'] [data-capture]")).w).toBe(width - 128 - 48);
      expect(await page.locator("[data-work-stage]").evaluate((el) => getComputedStyle(el).position)).toBe("static");
      await expect(page.getByRole("heading", { name: "Work", exact: true })).toBeVisible();
    });

    test("Play: each game sits under its words, wider than it is on a phone", async ({ page }) => {
      await page.goto("/");
      for (const beat of ["basketball", "chess"]) {
        const words = await box(page, `[data-beat='${beat}'] h3`);
        const game = await box(page, `[data-beat='${beat}'] [data-window]`);
        expect(game.y, beat).toBeGreaterThan(words.bottom);
        expect(game.w, beat).toBeGreaterThanOrEqual(480);
      }
    });

    test("Contact is one column: the card keeps its name clear of the code, and the form follows", async ({ page }) => {
      await page.goto("/");
      const card = await box(page, "[data-card]");
      expect(card.x).toBe(64);
      expect(card.w).toBe(560);
      const name = await page.locator("[data-card] span").first().evaluate((el) => Math.round(el.getBoundingClientRect().right));
      expect(name).toBeLessThanOrEqual((await box(page, "[data-card] svg[aria-label^='QR']")).x);
      const form = await box(page, "#contact form");
      expect(form.x).toBe(64);
      expect(form.y).toBeGreaterThan(card.bottom);
    });
  });
}

test.describe("768, motion on", () => {
  test.use({ viewport: { width: 768, height: 1024 }, colorScheme: "dark" });

  test("no room is reserved for a travel, and the page is as wide as the screen all the way down", async ({ page }) => {
    await page.goto("/");
    expect(await page.locator("#work > div").evaluate((el) => getComputedStyle(el, "::after").content)).toBe("none");
    expect(await page.locator("[data-work-stage]").evaluate((el) => getComputedStyle(el).position)).toBe("static");
    await expect(page.locator(".pin-spacer")).toHaveCount(0);
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let top = 0; top < height; top += 900) {
      await page.evaluate((y) => window.scrollTo(0, y), top);
      expect(await pageWidth(page), `at ${top}`).toBe(768);
    }
  });
});

test.describe("1024", () => {
  test.use({ viewport: { width: 1024, height: 768 }, colorScheme: "dark" });

  test("the wide compositions begin: two columns, and nothing wider than the page", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, reducedMotion: "reduce" });
    await pastBoot(context);
    const page = await context.newPage();
    await page.goto("/");
    expect(await pageWidth(page)).toBe(1024);
    const render = await box(page, "[data-render]");
    const words = await box(page, "[data-render] + div");
    expect(words.x).toBeGreaterThan(render.right);
    expect(words.y).toBe(render.y);
    expect((await box(page, "[data-signature]")).right).toBeLessThanOrEqual(960);
    const card = await box(page, "[data-card]");
    const form = await box(page, "#contact form");
    expect(form.x).toBeGreaterThan(card.right);
    await context.close();
  });

  test("Work is a strip that holds and travels; the window leaves a sliver of the next, and its capture has room", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#work")).toHaveAttribute("data-current", "input2pdf");
    expect(await page.locator("[data-work-stage]").evaluate((el) => getComputedStyle(el).position)).toBe("sticky");

    // 1024 less the two 64px margins and a 96px sliver: an 800px window, and 64px of the next one past its 32px gutter.
    const first = await page.locator("[data-window='input2pdf']").evaluate((el) => (el as HTMLElement).offsetWidth);
    expect(first).toBe(800);
    const capture = await page.locator("[data-window='input2pdf'] [data-capture]").evaluate((el) => (el as HTMLElement).offsetWidth);
    expect(capture).toBeGreaterThanOrEqual(380);

    // Two windows: 2 × 800 + 32 of strip in 896 of room.
    expect(await page.locator("#work > div").evaluate((el) => getComputedStyle(el, "::after").height)).toBe("736px");
    const top = await page.evaluate(() => {
      let y = 0;
      for (let node = document.getElementById("work") as HTMLElement | null; node; node = node.offsetParent as HTMLElement | null) y += node.offsetTop;
      return y;
    });
    await page.evaluate((y) => window.scrollTo(0, y), top + 736);
    await expect(page.locator("#work")).toHaveAttribute("data-current", "tabdeep");
    await expect.poll(async () => (await box(page, "[data-window='tabdeep']")).right).toBe(960);
  });
});
