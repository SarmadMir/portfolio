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
    // A fast landing can beat the window's own opening (it scales open as it arrives): wait for both.
    await expect.poll(async () => rect(page, '[data-window="input2pdf"]'), { timeout: 10_000 }).toMatchObject({ x: 64, y: 96 });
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

  test("the strip brings a focused window in at the system's base duration, not a long glide", async ({ page }) => {
    await page.goto("/");
    const start = await sectionTop(page, "work");
    await scrollTo(page, start);
    await expect(page.locator("#work")).toHaveAttribute("data-current", "input2pdf");
    await expect.poll(async () => (await rect(page, "[data-work-stage]")).y).toBe(64);
    // The page's scroll is the strip's travel; the last window is at the travel's end, 800px on.
    const landed = await page.evaluate(
      (end) =>
        new Promise<number>((resolve) => {
          const begun = performance.now();
          document.querySelector<HTMLElement>('[data-window="tabdeep"] a')!.focus();
          const check = () => {
            if (Math.round(window.scrollY) === end) resolve(performance.now() - begun);
            else if (performance.now() - begun > 3000) resolve(Infinity);
            else requestAnimationFrame(check);
          };
          requestAnimationFrame(check);
        }),
      start + 800,
    );
    // duration-base is 240 ms; a few frames either side.
    expect(landed).toBeLessThan(400);
    await expect.poll(async () => (await rect(page, '[data-window="tabdeep"]')).right).toBe(1440 - 64);
  });

  test("focus that moves on while the strip is still travelling is not dragged back out of view", async ({ page }) => {
    await page.goto("/");
    await scrollTo(page, await sectionTop(page, "work"));
    await expect(page.locator("#work")).toHaveAttribute("data-current", "input2pdf");
    await expect.poll(async () => (await rect(page, "[data-work-stage]")).y).toBe(64);
    // Into the second window, which starts the strip's travel, then straight on to Contact, far below.
    await page.locator('[data-window="tabdeep"]').getByRole("link", { name: /Open live site/ }).focus();
    const target = page.locator("#contact").getByRole("textbox").first();
    await target.focus();
    await page.waitForTimeout(1200);
    const box = await target.boundingBox();
    expect(box, "the field has a box").not.toBeNull();
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(900);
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

  test("what is already on screen when the choreography starts is simply there: it never blinks out", async ({ page }) => {
    // Every frame from the first: the lowest opacity the render and the facts beside it are ever drawn at.
    await page.addInitScript(() => {
      const seen = { lowest: 1, frames: 0 };
      (window as unknown as { __seen: typeof seen }).__seen = seen;
      const look = () => {
        for (const element of document.querySelectorAll("[data-render], [data-render] + div > *")) {
          seen.lowest = Math.min(seen.lowest, Number(getComputedStyle(element).opacity));
          seen.frames += 1;
        }
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    // The page opens part-way down, as a reload does: About is on screen before any script runs.
    await page.goto("/#about");
    await expect(page.locator("html")).toHaveAttribute("data-reveals", "");
    await expect(page.locator("[data-render]")).toBeInViewport();
    // Marked as having been there, which is not an arrival: nothing plays.
    await expect(page.locator("[data-render]")).toHaveAttribute("data-revealed", "there");
    const seen = await page.evaluate(() => (window as unknown as { __seen: { lowest: number; frames: number } }).__seen);
    expect(seen.frames).toBeGreaterThan(10);
    expect(seen.lowest).toBe(1);
    // What is further down has not arrived, and will.
    expect(await page.locator("[data-card]").evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
  });

  test("arrivals are watched by one observer, not a scroll trigger each: nothing is measured to set them up", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-reveals", "");
    // What has not arrived is held back by the stylesheet alone: nothing has written an opacity on it.
    const inline = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("[data-reveal]:not([data-revealed])")].map((element) => element.getAttribute("style") ?? "").filter((style) => /opacity/.test(style)),
    );
    expect(inline).toEqual([]);
    expect(await page.locator("[data-reveal]:not([data-revealed])").count()).toBeGreaterThan(3);
    // Held back at once, not eased out; and a window that also drifts or leans is still drawn 4% small.
    const card = page.locator("[data-card]");
    expect(await card.evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
    expect(await card.evaluate((el) => getComputedStyle(el).scale)).toBe("0.96");
    expect(await page.locator("[data-beat='chess'] [data-window]").evaluate((el) => getComputedStyle(el).scale)).toBe("0.96");
  });

  test("arriving leaves nothing behind: an element that has arrived keeps its own transitions, undelayed", async ({ page }) => {
    await page.goto("/");
    // Arrivals are set up in an idle period: scrolled to before then, About is already there and rightly does not arrive.
    await expect(page.locator("html")).toHaveAttribute("data-reveals", "");
    const card = page.locator("[data-card]");
    const row = page.locator("#about [data-reveal-stagger] > *").nth(2);
    const own = (target: typeof card) => target.evaluate((el) => ({ property: getComputedStyle(el).transitionProperty, delay: getComputedStyle(el).transitionDelay }));
    const before = { card: await own(card), row: await own(row) };
    await scrollTo(page, await sectionTop(page, "about"));
    // The group is what arrives (it is marked, its members are not), and it hands each member its place in the stagger: 80ms apiece.
    await expect(row.locator("xpath=..")).toHaveAttribute("data-revealed", "");
    await expect(row).toHaveCSS("--reveal-delay", "160ms");
    await scrollTo(page, await sectionTop(page, "contact"));
    await expect(card).toHaveAttribute("data-revealed", "");
    await expect.poll(() => card.evaluate((el) => getComputedStyle(el).opacity), { timeout: 10_000 }).toBe("1");
    await expect.poll(() => card.evaluate((el) => el.getAnimations().length)).toBe(0);
    expect({ card: await own(card), row: await own(row) }).toEqual(before);
  });

  test("printed, nothing is held back: what has not arrived is on the paper", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-reveals", "");
    const look = () =>
      page.evaluate(() => {
        const style = (selector: string) => getComputedStyle(document.querySelector(selector)!);
        return {
          card: [style("[data-card]").opacity, style("[data-card]").scale],
          text: [style("#play [data-reveal-stagger] > *").opacity, style("#play [data-reveal-stagger] > *").translate],
          title: style("#contact [data-section-title]").opacity,
          signature: style("[data-signature] path").strokeDashoffset,
        };
      });
    // On screen, none of these has arrived.
    expect((await look()).card).toEqual(["0", "0.96"]);
    await page.emulateMedia({ media: "print" });
    expect(await look()).toEqual({ card: ["1", "none"], text: ["1", "none"], title: "1", signature: "0px" });
  });

  test("while the strip travels nothing is measured: its distance was taken when the layout last changed", async ({ page }) => {
    await page.goto("/");
    const top = await sectionTop(page, "work");
    await scrollTo(page, top);
    await expect.poll(async () => (await rect(page, "[data-work-stage]")).y).toBe(64);
    // Counting starts once the page has settled: the travel is set up, the field has read the
    // layout and drawn, the fonts are in. A slow machine is still doing those when the stage first holds.
    await expect(page.locator("#work")).toHaveAttribute("data-current", "input2pdf");
    await expect(page.locator('canvas[data-stage="ready"]')).toHaveCount(1, { timeout: 15_000 });
    await page.evaluate(() => document.fonts.ready.then(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))));
    await page.evaluate(() => {
      const counts = { styles: 0 };
      (window as unknown as { __measured: typeof counts }).__measured = counts;
      const real = window.getComputedStyle;
      window.getComputedStyle = function (this: Window, element: Element, ...rest: [string?]) {
        if (element instanceof Element && element.matches("[data-work-track]")) counts.styles += 1;
        return real.call(this, element, ...rest);
      } as typeof real;
    });
    for (const step of [100, 250, 400, 550, 700]) {
      await scrollTo(page, top + step);
      await page.waitForTimeout(80);
    }
    await expect.poll(async () => (await rect(page, '[data-window="input2pdf"]')).x).toBeLessThan(0);
    expect(await page.evaluate(() => (window as unknown as { __measured: { styles: number } }).__measured.styles)).toBe(0);
  });

  test("the frame narrows and widens again: the strip stacks with nothing left on it, then travels as before", async ({ page }) => {
    await page.goto("/");
    await scrollTo(page, await sectionTop(page, "work"));
    await expect(page.locator("#work")).toHaveAttribute("data-current", "input2pdf");

    await page.setViewportSize({ width: 800, height: 900 });
    await expect(page.locator("#work")).not.toHaveAttribute("data-current", /.*/);
    await expect.poll(() => page.locator("[data-work-stage]").evaluate((el) => getComputedStyle(el).position)).toBe("static");
    expect(await page.locator("[data-work-track]").evaluate((el) => el.getAttribute("style") ?? "")).not.toMatch(/transform|translate/);
    expect(await page.locator("[data-window]").first().evaluate((el) => (el.parentElement as HTMLElement).style.getPropertyValue("--dim"))).toBe("");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(800);

    await page.setViewportSize({ width: 1440, height: 900 });
    // 700 of the 800px the strip travels at this width: held, and on its last window.
    const top = await sectionTop(page, "work");
    await scrollTo(page, top + 700);
    await expect(page.locator("#work")).toHaveAttribute("data-current", "tabdeep", { timeout: 10_000 });
    await expect.poll(async () => (await rect(page, "[data-work-stage]")).y).toBe(64);
  });

  test("motion is turned off while the page is open: everything is there, and nothing holds or travels", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-reveals", "");
    expect(await page.locator("[data-card]").evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(page.locator("html")).not.toHaveAttribute("data-reveals", /.*/);
    expect(await page.locator("[data-card]").evaluate((el) => [getComputedStyle(el).opacity, getComputedStyle(el).scale])).toEqual(["1", "none"]);
    await expect(page.locator("[data-revealed]")).toHaveCount(0);
    await expect.poll(() => page.locator("[data-work-stage]").evaluate((el) => getComputedStyle(el).position)).toBe("static");
    await expect(page.locator("#work")).not.toHaveAttribute("data-current", /.*/);
    // And the windows stack, as they do on a phone.
    expect(await page.locator("[data-work-track]").evaluate((el) => getComputedStyle(el).flexDirection)).toBe("column");
  });

  test("a title's letters rise out of their masks, and then it is plain text again", async ({ page }) => {
    // Every state the title goes through is recorded in the page: the rise lasts about half a second.
    await page.addInitScript(() => {
      const states: { letters: number; label: string | null; text: string }[] = [];
      (window as unknown as { __title: typeof states }).__title = states;
      const read = () => {
        const title = document.querySelector("#contact [data-section-title]");
        if (!title) return;
        const state = { letters: title.querySelectorAll("[data-letter]").length, label: title.getAttribute("aria-label"), text: title.textContent ?? "" };
        if (JSON.stringify(states.at(-1)) !== JSON.stringify(state)) states.push(state);
      };
      new MutationObserver(read).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-label"] });
    });
    await page.goto("/");
    const title = page.locator("#contact [data-section-title]");
    await expect.poll(() => title.evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
    await scrollTo(page, await sectionTop(page, "contact"));
    await expect(title).toHaveAttribute("data-revealed", "");
    await expect.poll(() => title.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    await expect.poll(() => title.locator("[data-letter]").count(), { timeout: 10_000 }).toBe(0);
    await expect(title).toHaveText("Contact");
    await expect(title).not.toHaveAttribute("aria-label", /.*/);
    await expect(page.locator("#contact").getByRole("heading", { level: 2, name: "Contact" })).toBeVisible();

    const states = await page.evaluate(() => (window as unknown as { __title: { letters: number; label: string | null; text: string }[] }).__title);
    // While split: seven letters, the same text, and its name kept whole for a reader.
    expect(states).toContainEqual({ letters: 7, label: "Contact", text: "Contact" });
    expect(states.at(-1)).toEqual({ letters: 0, label: null, text: "Contact" });
  });

  test("a title's letters rise from where they are set: nothing shifts when it is whole again", async ({ browser }) => {
    // Work's title is drawn on a phone, and its W and o are kerned: apart, the o would sit 1.5px to the right.
    const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
    await pastBoot(context);
    const page = await context.newPage();
    await page.addInitScript(() => {
      const seen: { split?: number[]; whole?: number[] } = {};
      (window as unknown as { __work: typeof seen }).__work = seen;
      new MutationObserver(() => {
        const title = document.querySelector("#work [data-section-title]");
        if (!title) return;
        const masks = [...title.querySelectorAll("[data-letter-mask]")];
        if (masks.length > 0) {
          seen.split ??= masks.map((mask) => mask.getBoundingClientRect().left - title.getBoundingClientRect().left);
        } else if (seen.split && !seen.whole && title.firstChild instanceof Text) {
          const text = title.firstChild;
          const range = document.createRange();
          seen.whole = Array.from(text.data, (_, index) => {
            range.setStart(text, index);
            range.setEnd(text, index + 1);
            return range.getBoundingClientRect().left - title.getBoundingClientRect().left;
          });
        }
      }).observe(document, { subtree: true, childList: true });
    });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-reveals", "");
    await page.locator("#work [data-section-title]").scrollIntoViewIfNeeded();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __work: { whole?: number[] } }).__work.whole?.length ?? 0), { timeout: 10_000 }).toBe(4);
    const { split, whole } = await page.evaluate(() => (window as unknown as { __work: { split: number[]; whole: number[] } }).__work);
    expect(split).toHaveLength(4);
    split.forEach((left, index) => expect(Math.abs(left - whole[index]), `letter ${index}`).toBeLessThan(0.1));
    await context.close();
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

test.describe("1440, motion on: Contact unfolds", () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark", reducedMotion: "no-preference" });

  /** The fold's tilt in degrees and its drop in px, read from the computed matrix (0, 0 when flat). */
  const fold = (page: Page) =>
    page.locator("[data-fold]").evaluate((element) => {
      const matrix = new DOMMatrix(getComputedStyle(element).transform === "none" ? undefined : getComputedStyle(element).transform);
      return { tilt: Math.round((Math.acos(Math.min(1, matrix.m22)) * 180) / Math.PI), drop: Math.round(matrix.m42) };
    });
  const contactAt = (page: Page, share: number) =>
    page.evaluate((at) => {
      const contact = document.getElementById("contact")!;
      window.scrollTo(0, contact.getBoundingClientRect().top + window.scrollY - window.innerHeight * at);
    }, share);

  test("as Contact arrives it swings up from lying back, and is flat once it is in view; scrolling back folds it again", async ({ page }) => {
    await page.goto("/");
    await expect.poll(() => page.locator("[data-fold]").evaluate((element) => element.style.transform), { timeout: 15_000 }).not.toBe("");
    await contactAt(page, 0.94);
    await expect.poll(async () => (await fold(page)).tilt).toBeGreaterThan(8);
    expect((await fold(page)).drop).toBeGreaterThan(40);

    await contactAt(page, 0.3);
    await expect.poll(() => fold(page)).toEqual({ tilt: 0, drop: 0 });

    await contactAt(page, 0.94);
    await expect.poll(async () => (await fold(page)).tilt).toBeGreaterThan(8);
  });

  test("the end of the page completes the fold, however short the page below Contact is", async ({ page }) => {
    await page.goto("/");
    await expect.poll(() => page.locator("[data-fold]").evaluate((element) => element.style.transform), { timeout: 15_000 }).not.toBe("");
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(() => fold(page)).toEqual({ tilt: 0, drop: 0 });
  });
});

test.describe("375 and reduced motion: nothing folds", () => {
  for (const [label, viewport, reducedMotion] of [
    ["375", { width: 375, height: 812 }, "no-preference"],
    ["1440 reduced", { width: 1440, height: 900 }, "reduce"],
  ] as const) {
    test(`${label}: Contact is flat wherever the page is`, async ({ browser }) => {
      const context = await browser.newContext({ viewport, reducedMotion });
      await pastBoot(context);
      const page = await context.newPage();
      await page.goto("/");
      // Every part of the choreography has had its idle period: whatever would fold has been set up by now.
      await expect(page.locator("html")).toHaveAttribute("data-choreography", "3", { timeout: 10_000 });
      await page.evaluate(() => window.scrollTo(0, document.getElementById("contact")!.offsetTop - window.innerHeight * 0.9));
      await page.waitForTimeout(400);
      expect(await page.locator("[data-fold]").evaluate((element) => getComputedStyle(element).transform)).toBe("none");
      await context.close();
    });
  }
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

test.describe("Work's hint and the docked label, 1440 with motion", () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
  const hint = (page: Page) => page.locator("[data-work-hint]").evaluate((el) => getComputedStyle(el).opacity);

  test('"Scroll to travel" fades out when the strip reaches its end and comes back as it is scrolled back', async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#work")).toHaveAttribute("data-current", "input2pdf");
    const start = await sectionTop(page, "work");
    await scrollTo(page, start + 400);
    await expect.poll(() => hint(page)).toBe("1");
    await scrollTo(page, start + 800);
    await expect.poll(() => hint(page)).toBe("0");
    await scrollTo(page, start + 1000);
    await expect.poll(() => hint(page)).toBe("0");
    await scrollTo(page, start + 400);
    await expect.poll(() => hint(page)).toBe("1");
  });

  test("the docked section name in the pill is ink-2, not ink-3 at label size", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#work")).toHaveAttribute("data-current", "input2pdf");
    await scrollTo(page, (await sectionTop(page, "work")) + 100);
    await page.mouse.move(700, 600);
    await expect(page.getByRole("navigation", { name: "Primary" })).toHaveAttribute("data-state", "pill");
    const eyebrow = page.locator("[data-dock-eyebrow]");
    await expect(eyebrow).toBeVisible();
    expect(await eyebrow.evaluate((el) => getComputedStyle(el).color)).toBe("rgb(167, 163, 155)");
  });
});

test.describe("reduced motion: the hint", () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark", reducedMotion: "reduce" });

  test('nothing travels, so there is no "Scroll to travel" to show', async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("[data-work-hint]")).toBeHidden();
  });
});

test.describe("Work at 1920, motion on", () => {
  test.use({ viewport: { width: 1920, height: 1080 }, colorScheme: "dark" });

  test("the strip starts on the content's left edge and ends on its right edge", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#work")).toHaveAttribute("data-current", "input2pdf");
    const start = await sectionTop(page, "work");
    const travel = await page.evaluate(() => Number.parseFloat(getComputedStyle(document.getElementById("work")!).getPropertyValue("--work-travel")));
    const content = await page.evaluate(() => {
      const box = document.querySelector("#work > div")!.getBoundingClientRect();
      return { left: Math.round(box.left), right: Math.round(box.right) };
    });
    await scrollTo(page, start);
    await expect.poll(async () => (await rect(page, '[data-window="input2pdf"]')).x).toBe(content.left);
    await scrollTo(page, start + travel);
    await expect.poll(async () => (await rect(page, '[data-window="tabdeep"]')).right).toBe(content.right);
  });
});

/** Waits until the page has stopped scrolling (a taskbar link glides there). */
async function scrolled(page: Page) {
  let last = -1;
  await expect(async () => {
    const now = await scrollY(page);
    const steady = now === last;
    last = now;
    expect(steady).toBe(true);
  }).toPass({ timeout: 10_000, intervals: [300] });
}

for (const [width, height] of [
  [1024, 768],
  [1440, 900],
] as const) {
  test.describe(`${width}, the taskbar's links`, () => {
    test.use({ viewport: { width, height }, colorScheme: "dark" });

    for (const name of ["About", "Play", "Contact"]) {
      test(`${name}: its heading lands fully below the pill`, async ({ page }) => {
        await page.goto("/");
        await expect(page.locator("#work")).toHaveAttribute("data-current", "input2pdf");
        await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name, exact: true }).click();
        await scrolled(page);
        const { title, pill } = await page.evaluate((id) => ({
          title: document.getElementById(`${id}-title`)!.getBoundingClientRect().top,
          pill: document.querySelector("[data-taskbar]")!.getBoundingClientRect().bottom,
        }), name.toLowerCase());
        expect(title).toBeGreaterThanOrEqual(pill + 16);
      });
    }
  });
}
