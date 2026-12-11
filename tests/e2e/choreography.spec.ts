import { expect, pastBoot, test, type Page } from "./fixtures";

/**
 * The page's motion, with motion on: Work pins and travels, things arrive as
 * the page reaches them, and the keyboard is never left behind. The static
 * states (reduced motion) are measured in sections.spec.ts.
 */

const scrollTo = (page: Page, top: number) => page.evaluate((y) => window.scrollTo(0, y), top);
const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));
const rect = (page: Page, selector: string) =>
  page.evaluate((query) => {
    const box = document.querySelector(query)!.getBoundingClientRect();
    return { x: Math.round(box.left), y: Math.round(box.top), right: Math.round(box.right), bottom: Math.round(box.bottom), w: Math.round(box.width) };
  }, selector);
const sectionTop = (page: Page, id: string) =>
  page.evaluate((name) => {
    let top = 0;
    for (let node = document.getElementById(name) as HTMLElement | null; node; node = node.offsetParent as HTMLElement | null) top += node.offsetTop;
    return top;
  }, id);

test.describe("1440, motion on", () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });

  test("the travel is part of the page from the first HTML: nothing below Work moves when the script starts", async ({ browser }) => {
    // Without scripts the reservation is off and the strip scrolls on its own.
    const plain = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
    const still = await plain.newPage();
    await still.goto("/");
    expect(await still.locator("#work > div").evaluate((el) => getComputedStyle(el, "::after").content)).toBe("none");
    expect(await still.locator("[data-work-track]").evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await plain.close();

    // With scripts, the reserved stretch is exactly the strip's travel, and Play is where it will stay.
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await pastBoot(context);
    const page = await context.newPage();
    await page.addInitScript(() => {
      const tops: number[] = [];
      (window as unknown as { __playTops: number[] }).__playTops = tops;
      const read = () => {
        const play = document.getElementById("play");
        if (play) tops.push(Math.round(play.getBoundingClientRect().top + window.scrollY));
        requestAnimationFrame(read);
      };
      requestAnimationFrame(read);
    });
    await page.goto("/");
    await expect(page.locator("#work")).toHaveAttribute("data-current", "input2pdf");
    expect(await page.locator("#work > div").evaluate((el) => getComputedStyle(el, "::after").height)).toBe("800px");
    expect(await page.locator("[data-work-stage]").evaluate((el) => getComputedStyle(el).position)).toBe("sticky");
    await expect(page.locator(".pin-spacer")).toHaveCount(0);
    const tops = await page.evaluate(() => (window as unknown as { __playTops: number[] }).__playTops);
    expect(new Set(tops).size, `Play's top moved: ${[...new Set(tops)].join(", ")}`).toBe(1);
    await context.close();
  });

  test("Work holds at 64px and the page's scroll becomes the strip's travel", async ({ page }) => {
    await page.goto("/");
    const work = page.locator("#work");
    await expect(work).toHaveAttribute("data-current", "input2pdf");
    const start = await sectionTop(page, "work");

    await scrollTo(page, start);
    await expect.poll(async () => (await rect(page, "[data-work-stage]")).y).toBe(64);
    // The window is still opening when the stage arrives; once open it is on the mockup's mark.
    await expect.poll(async () => (await rect(page, '[data-window="input2pdf"]')).x).toBe(64);
    expect((await rect(page, '[data-window="input2pdf"]')).y).toBe(96);
    await expect(work.locator("[data-work-count]")).toHaveText("01 / 02");

    // Half way: the stage has not moved, the strip has.
    await scrollTo(page, start + 400);
    await expect.poll(async () => (await rect(page, '[data-window="input2pdf"]')).x).toBe(64 - 400);
    expect((await rect(page, "[data-work-stage]")).y).toBe(64);
    const bar = await page.evaluate(() => getComputedStyle(document.querySelector("[data-work-bar]")!).scale);
    expect(bar).toBe("0.5 1");

    // The end: the last window's right edge is on the content's right edge, and it is the one in focus.
    await scrollTo(page, start + 800);
    await expect.poll(async () => (await rect(page, '[data-window="tabdeep"]')).right).toBe(1440 - 64);
    expect((await rect(page, "[data-work-stage]")).y).toBe(64);
    await expect(work.locator("[data-work-count]")).toHaveText("02 / 02");
    await expect(work).toHaveAttribute("data-current", "tabdeep");
    const dim = (id: string) =>
      page.evaluate((name) => getComputedStyle(document.querySelector(`[data-window="${name}"]`)!.parentElement!, "::after").opacity, id);
    expect(await dim("tabdeep")).toBe("0");
    expect(await dim("input2pdf")).toBe("0.3");

    // Past the end the stage lets go and the page moves on.
    await scrollTo(page, start + 1000);
    await expect.poll(async () => (await rect(page, "[data-work-stage]")).y).toBe(64 - 200);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1440);
  });

  test("the taskbar's Work link lands on the held stage, first window at 64, 96", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("navigation").getByRole("link", { name: "Work", exact: true }).click();
    await expect.poll(async () => (await rect(page, '[data-window="input2pdf"]')).y, { timeout: 10_000 }).toBe(96);
    expect((await rect(page, '[data-window="input2pdf"]')).x).toBe(64);
  });

  test("focus that lands in a window off to the side brings the strip to it", async ({ page }) => {
    await page.goto("/");
    const start = await sectionTop(page, "work");
    await scrollTo(page, start);
    // The travel is running (the stage is held by CSS before that, so its place says nothing).
    await expect(page.locator("#work")).toHaveAttribute("data-current", "input2pdf");
    await page.locator('[data-window="tabdeep"]').getByRole("link", { name: /Open live site/ }).focus();
    await expect.poll(async () => (await rect(page, '[data-window="tabdeep"]')).right, { timeout: 10_000 }).toBe(1440 - 64);
    await expect(page.locator("#work")).toHaveAttribute("data-current", "tabdeep");
  });

  test("focus that was already in a window when the travel starts is brought to it too", async ({ page }) => {
    // The choreography is set up when the page is idle. Hold that back, as a busy device does.
    await page.addInitScript(() => {
      window.requestIdleCallback = ((run: IdleRequestCallback) => window.setTimeout(() => run({ didTimeout: true, timeRemaining: () => 0 }), 2500)) as typeof window.requestIdleCallback;
      window.cancelIdleCallback = (handle: number) => window.clearTimeout(handle);
    });
    await page.goto("/");
    const start = await sectionTop(page, "work");
    await scrollTo(page, start);
    await page.locator('[data-window="tabdeep"]').getByRole("link", { name: /Open live site/ }).focus();
    await expect(page.locator("#work")).not.toHaveAttribute("data-current", /.+/);

    await expect(page.locator("#work")).toHaveAttribute("data-current", "tabdeep", { timeout: 15_000 });
    await expect.poll(async () => (await rect(page, '[data-window="tabdeep"]')).right, { timeout: 10_000 }).toBe(1440 - 64);
    await expect.poll(async () => (await rect(page, "[data-work-stage]")).y).toBe(64);
  });

  test("things arrive as the page reaches them, and stay", async ({ page }) => {
    await page.goto("/");
    const card = page.locator("[data-card]");
    // Not reached yet: there, focusable, and not yet shown.
    await expect.poll(() => card.evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
    await expect(page.locator("#contact").getByRole("heading", { level: 2, name: "Contact" })).toBeAttached();
    await scrollTo(page, await sectionTop(page, "contact"));
    await expect.poll(() => card.evaluate((el) => getComputedStyle(el).opacity), { timeout: 10_000 }).toBe("1");
    // Leaving and coming back does not replay it.
    await scrollTo(page, 0);
    await expect.poll(() => scrollY(page)).toBe(0);
    expect(await card.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  });

  test("the signature is written when About is reached", async ({ page }) => {
    await page.goto("/");
    const stroke = page.locator("[data-signature] path");
    await expect.poll(() => stroke.evaluate((el) => getComputedStyle(el).strokeDashoffset)).toBe("1px");
    await scrollTo(page, await sectionTop(page, "about"));
    await expect.poll(() => stroke.evaluate((el) => Number.parseFloat(getComputedStyle(el).strokeDashoffset)), { timeout: 10_000 }).toBe(0);
  });

  test("the hero's words fall behind and dim as the page leaves them", async ({ page }) => {
    await page.goto("/");
    const words = page.locator("#hero-name").locator("xpath=..");
    expect(await words.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    await scrollTo(page, 450);
    await expect.poll(() => words.evaluate((el) => Number(getComputedStyle(el).opacity))).toBeLessThan(0.5);
    await scrollTo(page, 0);
    await expect.poll(() => words.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  });

  test("keyboard: tabbing from the hero reaches a link in a section that has not arrived yet", async ({ page }) => {
    await page.goto("/");
    const save = page.getByRole("link", { name: "Save contact" });
    await save.focus();
    await expect(save).toBeFocused();
    await expect.poll(() => page.locator("[data-card]").evaluate((el) => getComputedStyle(el).opacity), { timeout: 10_000 }).toBe("1");
    await expect(save).toBeInViewport();
  });
});

test.describe("375, motion on", () => {
  test.use({ viewport: { width: 375, height: 812 }, colorScheme: "dark" });

  test("nothing is pinned: the windows stack and the page is as tall as its content", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".pin-spacer")).toHaveCount(0);
    const first = await rect(page, '[data-window="input2pdf"]');
    const second = await rect(page, '[data-window="tabdeep"]');
    expect(second.y).toBeGreaterThan(first.bottom);
    // Their place in the layout, not their box: a window that has not arrived yet is drawn slightly small.
    const left = (id: string) =>
      page.evaluate((name) => {
        let x = 0;
        for (let node = document.querySelector<HTMLElement>(`[data-window="${name}"]`); node; node = node.offsetParent as HTMLElement | null) x += node.offsetLeft;
        return x;
      }, id);
    expect(await left("input2pdf")).toBe(16);
    expect(await left("tabdeep")).toBe(16);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  });

  test("things still arrive", async ({ page }) => {
    await page.goto("/");
    const card = page.locator("[data-card]");
    await expect.poll(() => card.evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
    await scrollTo(page, await sectionTop(page, "contact"));
    await expect.poll(() => card.evaluate((el) => getComputedStyle(el).opacity), { timeout: 10_000 }).toBe("1");
  });
});

test.describe("reduced motion", () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark", reducedMotion: "reduce" });

  test("nothing is pinned, hidden or drifting: the page is its static self", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await expect(page.locator(".pin-spacer")).toHaveCount(0);
    for (const selector of ["[data-card]", "[data-render]", '[data-window="basketball"]']) {
      const style = await page.locator(selector).evaluate((el) => ({ opacity: getComputedStyle(el).opacity, transform: getComputedStyle(el).transform }));
      expect(style).toEqual({ opacity: "1", transform: "none" });
    }
    expect(await page.locator("[data-signature] path").evaluate((el) => getComputedStyle(el).strokeDashoffset)).toBe("0px");
  });
});
