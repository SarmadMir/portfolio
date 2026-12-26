import { expect, test, type Locator, type Page } from "./fixtures";

/**
 * The taskbar's motion, at full motion: the lens's travel, the pill's morph,
 * the docked title, the Home mark's bend, the small bar's hide, the keyboard and
 * the theme switch. Resting geometry is asserted in shell.spec.ts; here the
 * values that are mid-flight are polled until they land.
 */

const box = async (locator: Locator) => {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error("no box");
  return { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.width), h: Math.round(rect.height) };
};
const nav = (page: Page) => page.getByRole("navigation", { name: "Primary" });
const item = (page: Page, name: string) => nav(page).getByRole("link", { name, exact: true });
const lens = (page: Page) => nav(page).locator("[data-lens]");
const mark = (page: Page) => item(page, "Home").locator("path");
const settled = (page: Page) => expect(nav(page)).not.toHaveAttribute("data-morphing");
const scrollToSection = (page: Page, id: string) => page.evaluate((anchor) => window.scrollTo(0, document.getElementById(anchor)!.offsetTop), id);

const M_PATH = "M83 17 H17 V50 L50 70 L83 50 V83 H17";
const S_PATH = "M83 17 H17 V50 L50 50 L83 50 V83 H17";

test.describe("1440, full motion", () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });

  test("the lens ends on the hovered item, then on the section in view when the pointer leaves", async ({ page }) => {
    await page.goto("/");
    await item(page, "Contact").hover();
    // The lens lands on a spring: its place and its width settle together, so wait for the whole box.
    const target = await box(item(page, "Contact"));
    await expect.poll(async () => box(lens(page))).toMatchObject({ x: target.x, w: target.w });

    // Leaving the bar sends it home again.
    await page.mouse.move(700, 500);
    const home = await box(item(page, "Home"));
    await expect.poll(async () => box(lens(page))).toEqual(home);
  });

  test("the lens travels: between two items it is seen part-way", async ({ page }) => {
    await page.goto("/");
    await item(page, "About").hover();
    await expect.poll(async () => (await box(lens(page))).x).toBe((await box(item(page, "About"))).x);
    const from = (await box(item(page, "About"))).x;
    const to = (await box(item(page, "Contact"))).x;
    // Sampled every frame until it lands (not for a fixed time: the hover itself can take a while to arrive).
    const seen = page.evaluate(
      ([start, end]) =>
        new Promise<number[]>((resolve) => {
          const xs: number[] = [];
          const glass = document.querySelector("[data-lens]")!;
          const t0 = performance.now();
          const tick = () => {
            const x = Math.round(glass.getBoundingClientRect().x);
            if (x > start + 4 && x < end - 4) xs.push(x);
            if (x < end && performance.now() - t0 < 10_000) requestAnimationFrame(tick);
            else resolve(xs);
          };
          tick();
        }),
      [from, to],
    );
    await item(page, "Contact").hover();
    // A jump is never seen between the two; a travel is, at least once, however few frames the machine draws.
    expect((await seen).length).toBeGreaterThan(0);
    await expect.poll(async () => (await box(lens(page))).x).toBe(to);
  });

  test("the lens is on the section in view once the pill opens", async ({ page }) => {
    await page.goto("/");
    await scrollToSection(page, "play");
    await page.mouse.move(700, 500);
    await expect(nav(page)).toHaveAttribute("data-state", "pill");
    // A click without moving the pointer: a real move onto the pill opens it by hover first, and a slow
    // machine re-renders between the move and the press, so the button would be gone before it is pressed.
    await nav(page).getByRole("button", { name: "Open navigation" }).dispatchEvent("click", { detail: 1 });
    await expect(nav(page)).toHaveAttribute("data-state", "bar");
    await settled(page);
    await expect.poll(async () => (await box(lens(page))).x).toBe((await box(item(page, "Play"))).x);
    expect((await box(lens(page))).w).toBe((await box(item(page, "Play"))).w);
  });

  test("a resize moves the lens at once, without travel", async ({ page }) => {
    await page.goto("/");
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await box(lens(page))).toEqual(await box(item(page, "Home")));
    expect(await lens(page).evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  });

  test("the pill morphs in over time and settles on the static pill box; interrupted, it returns to the bar box exactly", async ({ page }) => {
    await page.goto("/");
    await page.waitForTimeout(400);
    const bar = await box(nav(page));
    await page.mouse.move(700, 500);

    // Watched frame by frame until the morph is over, however long the machine takes to get there:
    // a jump shows no width between the bar's and the pill's, a morph shows at least one
    // (several on a machine that keeps its frame rate; a starved one may draw only one).
    const widths = page.evaluate(
      () =>
        new Promise<number[]>((resolve) => {
          const out: number[] = [];
          const bar = document.querySelector("nav")!;
          const t0 = performance.now();
          const tick = () => {
            out.push(Math.round(bar.getBoundingClientRect().width));
            const landed = bar.dataset.state === "pill" && !bar.hasAttribute("data-morphing");
            if (!landed && performance.now() - t0 < 5000) requestAnimationFrame(tick);
            else resolve(out);
          };
          tick();
        }),
    );
    await scrollToSection(page, "about");
    const seen = await widths;

    await expect(nav(page)).toHaveAttribute("data-state", "pill");
    await settled(page);
    const pill = await box(nav(page));
    const between = new Set(seen.filter((width) => width > pill.w + 1 && width < bar.w - 1));
    expect(between.size).toBeGreaterThanOrEqual(1);
    expect(pill.h).toBe(40);
    expect(pill.y).toBe(24);
    expect(Math.abs(pill.x + pill.w / 2 - 720)).toBeLessThanOrEqual(1);
    expect(await nav(page).evaluate((el) => el.getAttribute("style") ?? "")).not.toMatch(/width|height|transform/);

    // Open it, and shut it again half-way: it reverses without a jump and ends on the pill.
    await nav(page).hover();
    await page.waitForTimeout(150);
    await page.mouse.move(700, 500);
    await expect(nav(page)).toHaveAttribute("data-state", "pill");
    await expect.poll(() => nav(page).getAttribute("data-morphing")).toBeNull();
    expect(await box(nav(page))).toEqual(pill);

    // And open it for good: the bar's own box, to the pixel.
    await nav(page).hover();
    await expect(nav(page)).toHaveAttribute("data-state", "bar");
    await settled(page);
    expect(await box(nav(page))).toEqual(bar);
  });

  test("the docked title names the section in view", async ({ page }) => {
    await page.goto("/");
    await scrollToSection(page, "about");
    await page.mouse.move(700, 500);
    await expect(nav(page)).toHaveAttribute("data-state", "pill");
    const title = nav(page).locator("[data-dock-title]");
    await expect(title).toHaveText("About");
    await scrollToSection(page, "play");
    await expect(title).toHaveText("Play");
    await scrollToSection(page, "contact");
    await expect(title).toHaveText("Contact");
    await scrollToSection(page, "work");
    await expect(nav(page).locator("[data-dock-eyebrow]")).toHaveText("Work");
    await settled(page);
    expect((await box(nav(page))).h).toBe(40);
  });

  test("the docked title names Work's window even when the window is named after the page stopped moving", async ({ page }) => {
    // A busy device: the choreography's idle periods come late, so the strip is set up with the visitor already in Work.
    await page.addInitScript(() => {
      const idle = window.requestIdleCallback.bind(window);
      window.requestIdleCallback = (run, options) => window.setTimeout(() => idle(run, options), 1500);
    });
    await page.goto("/");
    await page.mouse.move(700, 500);
    await page.evaluate(() => window.scrollTo(0, document.getElementById("work")!.offsetTop + 40));
    await expect(page.locator("#work")).toHaveAttribute("data-current", /.+/, { timeout: 10_000 });
    // No scroll after this: the name arrives anyway.
    await expect(nav(page).locator("[data-dock-eyebrow]")).toHaveText("Work");
    await expect(nav(page).locator("[data-dock-title]")).not.toHaveText("Work");
  });

  test("the old title leaves upward while the new one arrives, then only the new one is left", async ({ page }) => {
    await page.goto("/");
    await scrollToSection(page, "about");
    await page.mouse.move(700, 500);
    await expect(nav(page).locator("[data-dock-title]")).toHaveText("About");
    await settled(page);

    // The leaving copy is there for a quarter of a second: every change to it is recorded in the page, so none is missed.
    const leaving = page.evaluate(
      () =>
        new Promise<string[]>((resolve) => {
          const out = document.querySelector("[data-dock] span[aria-hidden='true']")!;
          const texts: string[] = [];
          const done = () => {
            observer.disconnect();
            resolve(texts);
          };
          const observer = new MutationObserver(() => {
            texts.push(out.textContent ?? "");
            if (texts.length > 1 && texts.at(-1) === "") done();
          });
          observer.observe(out, { childList: true, subtree: true, characterData: true });
          window.setTimeout(done, 5000);
        }),
    );
    await scrollToSection(page, "play");
    const texts = await leaving;
    expect(texts.some((text) => text.includes("About")), `the leaving copy read: ${JSON.stringify(texts)}`).toBe(true);
    expect(texts.at(-1)).toBe("");
    await expect(nav(page).locator("[data-dock-title]")).toHaveText("Play");
  });

  test("the Home mark bends M to S on hover and back on leave", async ({ page }) => {
    await page.goto("/");
    await expect(mark(page)).toHaveAttribute("d", M_PATH);
    await item(page, "Home").hover();
    await expect(mark(page)).toHaveAttribute("d", S_PATH);
    await page.mouse.move(700, 500);
    await expect(mark(page)).toHaveAttribute("d", M_PATH);
  });

  test("the Home mark bends on keyboard focus and back on blur", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(item(page, "Home")).toBeFocused();
    await expect(mark(page)).toHaveAttribute("d", S_PATH);
    await page.keyboard.press("Tab");
    await expect(item(page, "About")).toBeFocused();
    await expect(mark(page)).toHaveAttribute("d", M_PATH);
  });

  test("arrows move focus along the bar, Home and End go to the ends", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(item(page, "Home")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(item(page, "About")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(item(page, "Work")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(item(page, "About")).toBeFocused();
    await page.keyboard.press("End");
    await expect(item(page, "Contact")).toBeFocused();
    await page.keyboard.press("Home");
    await expect(item(page, "Home")).toBeFocused();
    await expect.poll(async () => (await box(lens(page))).x).toBe((await box(item(page, "Home"))).x);
    await page.keyboard.press("End");
    await expect.poll(async () => (await box(lens(page))).x).toBe((await box(item(page, "Contact"))).x);
  });

  test("Esc closes an opened pill and puts focus back on the chevron that opened it", async ({ page }) => {
    await page.goto("/");
    await scrollToSection(page, "about");
    await page.mouse.move(700, 500);
    await expect(nav(page)).toHaveAttribute("data-state", "pill");
    const chevron = nav(page).getByRole("button", { name: "Open navigation" });
    await chevron.focus();
    await page.keyboard.press("Enter");
    await expect(nav(page)).toHaveAttribute("data-state", "bar");
    await expect(item(page, "About")).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(nav(page)).toHaveAttribute("data-state", "pill");
    await expect(chevron).toBeFocused();
  });

  test("the theme switch cross-fades through a view transition, and lands on the other theme", async ({ page }) => {
    await page.addInitScript(() => {
      const start = document.startViewTransition?.bind(document);
      (window as unknown as { __transitions: number }).__transitions = 0;
      if (start) document.startViewTransition = ((cb: () => void) => {
        (window as unknown as { __transitions: number }).__transitions += 1;
        return start(cb);
      }) as typeof document.startViewTransition;
    });
    await page.goto("/");
    await page.getByRole("button", { name: "Switch to light theme" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.getByRole("button", { name: "Switch to dark theme" })).toBeVisible();
    await expect(page.locator("html")).not.toHaveAttribute("data-transition");
    expect(await page.evaluate(() => (window as unknown as { __transitions: number }).__transitions)).toBe(1);
    await page.getByRole("button", { name: "Switch to dark theme" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });
});

test.describe("375, full motion", () => {
  test.use({ viewport: { width: 375, height: 812 }, colorScheme: "dark" });

  test("the bottom bar hides after scrolling down and returns after scrolling up", async ({ page }) => {
    await page.goto("/");
    const rest = await box(nav(page));
    expect(rest.y).toBe(812 - 24 - 56);

    await page.mouse.move(180, 400);
    await page.mouse.wheel(0, 900);
    await expect.poll(async () => (await box(nav(page))).y).toBeGreaterThan(812);
    await page.mouse.wheel(0, -300);
    await expect.poll(async () => (await box(nav(page))).y).toBe(rest.y);
  });

  test("the theme control goes with the bar: up out of view while the page moves down, back with it", async ({ page }) => {
    await page.goto("/");
    const control = page.getByRole("button", { name: "Switch to light theme" });
    const rest = await box(control);
    expect(rest.y).toBe(12);

    await page.mouse.move(180, 400);
    await page.mouse.wheel(0, 900);
    await expect.poll(async () => (await box(control)).y + rest.h).toBeLessThanOrEqual(0);
    await page.mouse.wheel(0, -300);
    await expect.poll(() => box(control)).toEqual(rest);
  });

  test("at the end of the page the bar comes back but the theme control does not: it would sit on the contact buttons", async ({ page }) => {
    await page.goto("/");
    const control = page.getByRole("button", { name: "Switch to light theme" });
    const rest = await box(control);
    const barRest = await box(nav(page));
    await page.mouse.move(180, 400);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.mouse.wheel(0, 400);
    await expect(page.locator("html")).not.toHaveClass(/lenis-scrolling/, { timeout: 10_000 });
    await expect
      .poll(() => page.evaluate(() => Math.round(document.documentElement.scrollHeight - window.innerHeight - window.scrollY)))
      .toBeLessThanOrEqual(1);
    await expect.poll(async () => (await box(nav(page))).y).toBe(barRest.y);
    await expect.poll(async () => (await box(control)).y + rest.h).toBeLessThanOrEqual(0);
    // On the way back up it returns.
    await page.mouse.wheel(0, -300);
    await expect.poll(() => box(control)).toEqual(rest);
  });

  test("the theme control comes back when focus reaches it", async ({ page }) => {
    await page.goto("/");
    const control = page.getByRole("button", { name: "Switch to light theme" });
    await page.mouse.move(180, 400);
    await page.mouse.wheel(0, 1400);
    await expect.poll(async () => (await box(control)).y).toBeLessThan(0);
    // The smooth scroll has come to rest (Lenis marks <html> while it moves; a stalled frame loop is not rest).
    const scrollY = () => page.evaluate(() => window.scrollY);
    await expect(page.locator("html")).not.toHaveClass(/lenis-scrolling/, { timeout: 10_000 });
    const depth = await scrollY();
    // By keyboard: the skip link and the bar's five items come first, then the control.
    for (let i = 0; i < 12 && !(await control.evaluate((element) => element === document.activeElement)); i += 1) await page.keyboard.press("Tab");
    await expect(control).toBeFocused();
    await expect.poll(async () => (await box(control)).y).toBe(12);
    // It came back to the visitor; the visitor was not taken back to it.
    expect(await scrollY()).toBe(depth);
  });

  test("it is shown at the top of the page and while focus is inside it", async ({ page }) => {
    await page.goto("/");
    await page.mouse.move(180, 400);
    await page.mouse.wheel(0, 900);
    await expect.poll(async () => (await box(nav(page))).y).toBeGreaterThan(812);
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(item(page, "Home")).toBeFocused();
    await expect.poll(async () => (await box(nav(page))).y).toBe(812 - 24 - 56);
  });
});

test.describe("reduced motion", () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark", reducedMotion: "reduce" });

  test("every state lands at once: no morph, no bend, no lens travel", async ({ page }) => {
    await page.goto("/");
    await item(page, "Contact").hover();
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await box(lens(page))).toEqual(await box(item(page, "Contact")));
    await item(page, "Home").hover();
    await expect(mark(page)).toHaveAttribute("d", M_PATH);

    await page.mouse.move(700, 500);
    await scrollToSection(page, "about");
    await expect(nav(page)).toHaveAttribute("data-state", "pill");
    expect(await nav(page).getAttribute("data-morphing")).toBeNull();
    expect((await box(nav(page))).h).toBe(40);
  });

  test("the theme switches at once, with no view transition", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Switch to light theme" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator("html")).not.toHaveAttribute("data-transition");
  });
});
