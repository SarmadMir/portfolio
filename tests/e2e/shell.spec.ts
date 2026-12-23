import { expect, pastBoot, test, type Locator, type Page } from "./fixtures";

/**
 * The shell against the mockups ("Hero + taskbar · 1440", "Taskbar states",
 * "Taskbar · 375", and the light hero): the bar, the Home slot, the lens, the
 * pill, the bottom bar and the theme control. Positions are the mockups' own.
 */

const box = async (locator: Locator) => {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error("no box");
  return { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.width), h: Math.round(rect.height) };
};
const style = (locator: Locator, property: string) => locator.evaluate((el, name) => getComputedStyle(el).getPropertyValue(name), property);
const nav = (page: Page) => page.getByRole("navigation", { name: "Primary" });
const item = (page: Page, name: string) => nav(page).getByRole("link", { name, exact: true });
/** The bar and the pill morph over 480ms: geometry is asserted once the morph has ended. */
const settled = (page: Page) => expect(nav(page)).not.toHaveAttribute("data-morphing");

test.describe("1440, dark", () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });

  test("the bar: 48px of frosted slate, 24px from the top, centred, five items", async ({ page }) => {
    await page.goto("/");
    const bar = await box(nav(page));
    expect(bar.y).toBe(24);
    expect(bar.h).toBe(48);
    expect(Math.abs(bar.x + bar.w / 2 - 720)).toBeLessThanOrEqual(1);
    expect(await style(nav(page), "border-top-left-radius")).toBe("20px");
    expect(await style(nav(page), "background-color")).toBe("rgba(28, 30, 34, 0.72)");
    expect(await style(nav(page), "border-top-color")).toBe("rgba(255, 255, 255, 0.08)");
    expect(await style(nav(page), "backdrop-filter")).toBe("blur(20px) saturate(1.1)");
    expect(await style(nav(page), "box-shadow")).toContain("rgba(255, 255, 255, 0.1) 0px 1px 0px 0px inset");
    await expect(nav(page).getByRole("link")).toHaveText(["", "About", "Work", "Play", "Contact"]);
  });

  test("the Home slot: a 40px circle, 4px inside the bar, carrying the 16px mark in ink", async ({ page }) => {
    await page.goto("/");
    const bar = await box(nav(page));
    const home = await box(item(page, "Home"));
    expect([home.w, home.h]).toEqual([40, 40]);
    expect(home.y).toBe(28);
    expect(home.x - bar.x).toBe(5); // the 1px frost border, then space-1
    expect(await style(item(page, "Home"), "background-color")).toBe("color(srgb 0.145098 0.156863 0.176471 / 0.72)");
    const mark = item(page, "Home").locator("svg");
    // Laid out at 16px; under the lens it is drawn 1.16 larger by transform.
    expect([await style(mark, "width"), await style(mark, "height")]).toEqual(["16px", "16px"]);
    await expect(mark.locator("path")).toHaveAttribute("d", "M83 17 H17 V50 L50 70 L83 50 V83 H17");
    expect(await style(item(page, "Home"), "color")).toBe("rgb(231, 228, 222)");
  });

  test("labels are the taskbar role in ink-2, 40px tall with 12px padding", async ({ page }) => {
    await page.goto("/");
    const about = item(page, "About");
    expect((await box(about)).h).toBe(40);
    expect(await style(about, "padding-left")).toBe("12px");
    expect(await style(about, "font-size")).toBe("14px");
    expect(await style(about, "font-weight")).toBe("500");
    expect(await style(about, "letter-spacing")).toBe("0.14px");
    expect(await style(about, "color")).toBe("rgb(167, 163, 155)");
  });

  test("static state: the lens is on Home, with the mark magnified 1.16 inside it", async ({ page }) => {
    await page.goto("/");
    const lens = nav(page).locator("[data-lens]");
    await expect(item(page, "Home")).toHaveAttribute("aria-current", "location");
    expect(await box(lens)).toEqual(await box(item(page, "Home")));
    expect(await style(lens, "background-color")).toBe("color(srgb 0.145098 0.156863 0.176471 / 0.8)");
    expect(await style(item(page, "Home").locator("svg"), "scale")).toBe("1.16");
  });

  test("the lens follows the section in view: its label turns accent-text at 1.16, and the bar does not reflow", async ({ page }) => {
    await page.goto("/");
    const before = await box(nav(page));
    await item(page, "Work").hover();
    const lens = nav(page).locator("[data-lens]");
    await expect.poll(async () => (await box(lens)).x).toBe((await box(item(page, "Work"))).x);
    expect((await box(lens)).h).toBe(40);
    expect((await box(lens)).w).toBe((await box(item(page, "Work"))).w);
    await expect.poll(() => style(item(page, "Work"), "color")).toBe("rgb(207, 169, 122)");
    expect(await style(item(page, "Work").locator("[data-label]"), "scale")).toBe("1.16");
    await expect.poll(() => style(item(page, "Home").locator("svg"), "scale")).toBe("none");
    expect(await box(nav(page))).toEqual(before);
  });

  test("past the hero the bar is a 40px pill with the mark, the docked title and a chevron", async ({ page }) => {
    await page.goto("/");
    await page.locator("#about").scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo(0, document.getElementById("about")!.offsetTop));
    await page.mouse.move(700, 500);
    await expect(nav(page)).toHaveAttribute("data-state", "pill");
    await settled(page);
    const pill = await box(nav(page));
    expect(pill.h).toBe(40);
    expect(pill.y).toBe(24);
    expect(Math.abs(pill.x + pill.w / 2 - 720)).toBeLessThanOrEqual(1);
    expect(await style(nav(page), "border-top-left-radius")).toBe("999px");
    expect(await style(nav(page), "box-shadow")).toContain("rgba(0, 0, 0, 0.65) 0px 10px 28px -10px");
    expect(await box(item(page, "Home"))).toMatchObject({ w: 32, h: 32 });
    await expect(nav(page).locator("[data-dock-title]")).toHaveText("About");
    await expect(item(page, "About")).toBeHidden();
    await expect(nav(page).getByRole("button", { name: "Open navigation" })).toBeVisible();
    // A finger needs 44px; the drawn chevron stays small.
    const chevron = await box(nav(page).getByRole("button", { name: "Open navigation" }));
    expect(chevron.w).toBeGreaterThanOrEqual(44);
    expect(chevron.h).toBeGreaterThanOrEqual(44);
  });

  test("the pill opens back into the bar on hover, on focus and from its chevron", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => window.scrollTo(0, document.getElementById("about")!.offsetTop));
    await page.mouse.move(700, 500);
    await expect(nav(page)).toHaveAttribute("data-state", "pill");
    await settled(page);

    await nav(page).hover();
    await expect(nav(page)).toHaveAttribute("data-state", "bar");
    await expect(item(page, "Contact")).toBeVisible();
    await page.mouse.move(700, 500);
    await expect(nav(page)).toHaveAttribute("data-state", "pill");
    await settled(page);

    // The chevron is for a finger: a mouse opens the bar by arriving, before it can click anything.
    // So it is tapped here, with no pointer over the bar, and the bar stays open.
    await nav(page).getByRole("button", { name: "Open navigation" }).dispatchEvent("click", { detail: 1 });
    await expect(nav(page)).toHaveAttribute("data-state", "bar");
    await expect(item(page, "About")).toHaveAttribute("aria-current", "location");
  });

  test("the theme control: a frosted 40px circle, 64px from the right, level with the bar", async ({ page }) => {
    await page.goto("/");
    const control = page.getByRole("button", { name: "Switch to light theme" });
    expect(await box(control)).toEqual({ x: 1440 - 64 - 40, y: 28, w: 40, h: 40 });
    expect(await style(control, "background-color")).toBe("rgba(28, 30, 34, 0.72)");
    expect(await box(control.locator("svg:visible"))).toMatchObject({ w: 20, h: 20 });

    await control.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.getByRole("button", { name: "Switch to dark theme" })).toBeVisible();
    expect(await style(nav(page), "background-color")).toBe("rgba(245, 242, 237, 0.72)");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });

  test("the theme control stays where it is at any depth of the page, and switches from there", async ({ page }) => {
    await page.goto("/");
    const control = page.getByRole("button", { name: "Switch to light theme" });
    for (const id of ["about", "play", "contact"]) {
      await page.evaluate((section) => window.scrollTo(0, document.getElementById(section)!.offsetTop + 200), id);
      await expect.poll(() => box(control), { message: id }).toEqual({ x: 1440 - 64 - 40, y: 28, w: 40, h: 40 });
    }
    const depth = await page.evaluate(() => window.scrollY);
    await control.focus();
    await control.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    // Reaching it by keyboard does not take the visitor back to the top.
    expect(await page.evaluate(() => window.scrollY)).toBe(depth);
  });

  test("every item is reachable by keyboard, starting with a skip link", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
    const order: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      await page.keyboard.press("Tab");
      order.push(await page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent ?? ""));
    }
    expect(order).toEqual(["Home", "About", "Work", "Play", "Contact"]);
    await expect(item(page, "Contact")).toBeFocused();
    expect(await style(item(page, "Contact"), "outline-style")).toBe("solid");
    expect(await style(item(page, "Contact"), "outline-width")).toBe("2px");
    expect(await style(item(page, "Contact"), "outline-offset")).toBe("2px");
  });
});

test.describe("1440, light", () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });

  test("limestone: the bar is surface at 72% with an ink edge; the slot and the lens are a step darker", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    expect(await style(nav(page), "background-color")).toBe("rgba(245, 242, 237, 0.72)");
    expect(await style(nav(page), "border-top-color")).toBe("rgba(31, 30, 27, 0.1)");
    expect(await style(nav(page), "box-shadow")).toContain("rgba(255, 255, 255, 0.55) 0px 1px 0px 0px inset");
    expect(await style(item(page, "Home"), "background-color")).toBe("color(srgb 0.882353 0.862745 0.827451 / 0.72)");
    expect(await style(item(page, "Home"), "color")).toBe("rgb(31, 30, 27)");
    await item(page, "Work").hover();
    await expect.poll(() => style(item(page, "Work"), "color")).toBe("rgb(107, 76, 37)");
  });
});

test.describe("375", () => {
  test.use({ viewport: { width: 375, height: 812 }, colorScheme: "dark" });

  test("the bar sits at the bottom: 56px tall, 12px from the sides, 24px up, 48px targets", async ({ page }) => {
    await page.goto("/");
    expect(await box(nav(page))).toEqual({ x: 12, y: 812 - 24 - 56, w: 351, h: 56 });
    expect(await style(nav(page), "border-top-left-radius")).toBe("20px");
    expect(await style(nav(page), "backdrop-filter")).toBe("blur(14px) saturate(1.1)");
    expect(await box(item(page, "Home"))).toMatchObject({ w: 48, h: 48 });
    for (const name of ["About", "Work", "Play", "Contact"]) {
      const target = await box(item(page, name));
      expect(target.h, name).toBe(48);
      expect(target.w, name).toBeGreaterThanOrEqual(48);
    }
    expect(await style(item(page, "About"), "font-size")).toBe("13px");
  });

  test("the bar is the system's frosted slate: surface at 72% over a 14px blur", async ({ page }) => {
    await page.goto("/");
    // Headless Chromium does not draw the blur, so text under the bar looks sharp in its screenshots;
    // a browser that blurs shows it as the design system specifies. The values are what is held here.
    const alpha = async () => {
      const colour = await style(nav(page), "background-color");
      return Number(/\/ ([\d.]+)\)$/.exec(colour)?.[1] ?? /rgba\([^)]*, ([\d.]+)\)$/.exec(colour)?.[1] ?? 1);
    };
    expect(await alpha(), "dark").toBeCloseTo(0.72, 2);
    expect(await style(nav(page), "backdrop-filter")).toContain("blur(14px)");
    await page.emulateMedia({ colorScheme: "light" });
    await expect.poll(alpha, { message: "light" }).toBeCloseTo(0.72, 2);
  });

  test("at the very bottom of the page the last links clear the bar by at least 16px", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(async () => (await box(nav(page))).y).toBe(812 - 24 - 56);
    const last = page.locator("#contact ul a").last();
    const gap = (await box(nav(page))).y - ((await box(last)).y + (await box(last)).h);
    expect(gap).toBeGreaterThanOrEqual(16);
  });

  test("it never becomes a pill; the lens marks the section in view at 36px", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => window.scrollTo(0, document.getElementById("about")!.offsetTop));
    await expect(item(page, "About")).toHaveAttribute("aria-current", "location");
    await expect(nav(page)).toHaveAttribute("data-state", "bar");
    const lens = nav(page).locator("[data-lens]");
    await expect.poll(async () => (await box(lens)).x).toBe((await box(item(page, "About"))).x);
    expect((await box(lens)).h).toBe(36);
    await expect.poll(() => style(item(page, "About"), "color")).toBe("rgb(207, 169, 122)");
  });

  test("the theme control is a 44px target at the top right", async ({ page }) => {
    await page.goto("/");
    expect(await box(page.getByRole("button", { name: "Switch to light theme" }))).toEqual({ x: 375 - 16 - 44, y: 12, w: 44, h: 44 });
  });
});

/**
 * The cursor's dot (README, Motion: try-and-decide): 8px, following the pointer,
 * 24px over anything that can be pressed. The system cursor is never taken away.
 */
const dot = (page: Page) => page.locator("[data-cursor]");
/**
 * Puts the mouse on the page at x, y once the dot is listening. A move made
 * before the page has hydrated reaches no listener (a slow machine is still
 * hydrating when the HTML is up), and a visitor's mouse keeps moving, so this
 * nudges it until the dot answers.
 */
const mouseOnPage = async (page: Page, x: number, y: number) => {
  let nudge = 0;
  await expect(async () => {
    nudge += 1;
    await page.mouse.move(x, y + (nudge % 2));
    await expect(dot(page)).not.toHaveAttribute("data-cursor", "hidden", { timeout: 250 });
  }).toPass({ timeout: 15_000 });
  await page.mouse.move(x, y);
};
const centre = async (locator: Locator) => {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error("no box");
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, w: rect.width };
};
/** Where the dot's centre is, to the nearest pixel. */
const at = async (locator: Locator) => {
  const { x, y } = await centre(locator);
  return [Math.round(x), Math.round(y)];
};

test.describe("the cursor's dot: 1440, a mouse", () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });

  test("is not there until a mouse moves, then follows it; the system cursor stays", async ({ page }) => {
    await page.goto("/");
    await expect(dot(page)).toHaveAttribute("data-cursor", "hidden");
    expect(await style(dot(page), "opacity")).toBe("0");
    await mouseOnPage(page, 900, 500);
    await expect(dot(page)).toHaveAttribute("data-cursor", "rest");
    // The dot eases after the pointer on both axes: wait for the whole point, not one axis of it.
    await expect.poll(() => at(dot(page))).toEqual([900, 500]);
    expect((await centre(dot(page))).w).toBeCloseTo(8, 0);
    await page.mouse.move(300, 700, { steps: 4 });
    await expect.poll(() => at(dot(page))).toEqual([300, 700]);
    expect(await style(dot(page), "pointer-events")).toBe("none");
    expect(await style(dot(page), "z-index")).toBe("60");
    await expect(dot(page)).toHaveAttribute("aria-hidden", "true");
    expect(await page.evaluate(() => [getComputedStyle(document.documentElement).cursor, getComputedStyle(document.body).cursor])).toEqual(["auto", "auto"]);
  });

  test("grows to 24px over a link and comes back to 8px off it", async ({ page }) => {
    await page.goto("/");
    const work = page.locator("#top").getByRole("link", { name: "Work" });
    await mouseOnPage(page, 900, 500);
    await work.hover();
    await expect(dot(page)).toHaveAttribute("data-cursor", "over");
    await expect.poll(async () => Math.round((await centre(dot(page))).w)).toBe(24);
    await page.mouse.move(900, 500);
    await expect(dot(page)).toHaveAttribute("data-cursor", "rest");
    await expect.poll(async () => Math.round((await centre(dot(page))).w)).toBe(8);
  });

  test("leaves where text is typed", async ({ page }) => {
    await page.goto("/");
    await mouseOnPage(page, 900, 500);
    await expect(dot(page)).toHaveAttribute("data-cursor", "rest");
    await page.getByLabel("Name").hover();
    await expect(dot(page)).toHaveAttribute("data-cursor", "away");
    await expect.poll(() => style(dot(page), "opacity")).toBe("0");
  });

  test("goes when the pointer leaves the page", async ({ page }) => {
    await page.goto("/");
    await mouseOnPage(page, 900, 500);
    await expect(dot(page)).toHaveAttribute("data-cursor", "rest");
    await page.evaluate(() => document.documentElement.dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" })));
    await expect(dot(page)).toHaveAttribute("data-cursor", "hidden");
  });
});

test.describe("the cursor's dot: where it does not belong", () => {
  test("a finger never brings it, and takes away what a mouse brought", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
    await pastBoot(context);
    const page = await context.newPage();
    await page.goto("/");
    // First that the dot is listening at all: a mouse brings it.
    await mouseOnPage(page, 180, 400);
    await expect(dot(page)).not.toHaveAttribute("data-cursor", "hidden");
    await page.touchscreen.tap(180, 300);
    await expect(dot(page)).toHaveAttribute("data-cursor", "hidden");
    await page.touchscreen.tap(200, 500);
    await page.waitForTimeout(200);
    await expect(dot(page)).toHaveAttribute("data-cursor", "hidden");
    await context.close();
  });

  test("reduced motion: nothing follows the pointer", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    await pastBoot(context);
    const page = await context.newPage();
    await page.goto("/");
    // The page has hydrated and every idle setup has run: a dot that would follow would be following by now.
    await expect(page.locator("html")).toHaveAttribute("data-choreography", "3", { timeout: 10_000 });
    await page.mouse.move(900, 500);
    await page.mouse.move(700, 400, { steps: 4 });
    await page.waitForTimeout(200);
    await expect(dot(page)).toHaveAttribute("data-cursor", "hidden");
    await context.close();
  });
});
