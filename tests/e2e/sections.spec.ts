import { expect, pastBoot, test, type Locator, type Page } from "./fixtures";

/**
 * The sections in their static states, against the M0 screens (page 05) and
 * the light theme (page 07). Numbers are the mockups' own; reduced motion is
 * on so nothing is mid-flight when it is measured.
 */

const box = async (locator: Locator) => {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error("no box");
  return { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.width), h: Math.round(rect.height) };
};
const style = (locator: Locator, property: string) => locator.evaluate((el, name) => getComputedStyle(el).getPropertyValue(name), property);
const near = (actual: number, expected: number, tolerance = 2) => expect(Math.abs(actual - expected), `${actual} is not within ${tolerance} of ${expected}`).toBeLessThanOrEqual(tolerance);

/** Brings a section to where its mockup frames it: `offset` px between the viewport's top and the section's. */
async function frame(page: Page, id: string, offset: number) {
  await page.evaluate(
    ([target, gap]) => {
      const element = document.getElementById(target as string)!;
      window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY - (gap as number));
    },
    [id, offset] as const,
  );
  await page.mouse.move(5, 5);
}

const INK = "rgb(231, 228, 222)";
const INK_2 = "rgb(167, 163, 155)";
const INK_3 = "rgb(149, 144, 136)";
const ACCENT = "rgb(176, 138, 90)";
const SURFACE = "rgb(28, 30, 34)";
const SURFACE_2 = "rgb(37, 40, 45)";

test.use({ reducedMotion: "reduce" });

test.describe("1440, dark", () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });

  test("hero: the name at 64, 330 in the hero role, the fact line, two actions, the Scroll label", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    const name = page.getByRole("heading", { level: 1 });
    await expect(name).toHaveText("Sarmad Mir");
    const at = await box(name);
    expect(at.x).toBe(64);
    near(at.y, 330);
    expect(await style(name, "font-size")).toBe("72px");
    expect(await style(name, "line-height")).toBe("72px");
    expect(await style(name, "font-weight")).toBe("400");
    expect((await style(name, "font-family")).split(",")[0]).toContain("Marcellus");
    expect(await style(name, "color")).toBe(INK);

    const fact = page.getByText("Software engineer. 5+ years in TypeScript, React and Node, mostly on healthcare systems.");
    expect(await style(fact, "color")).toBe(INK_2);
    expect(await style(fact, "font-size")).toBe("18px");
    expect((await box(fact)).w).toBeLessThanOrEqual(420);
    near((await box(fact)).y, at.y + 72 + 24);

    const hero = page.locator("#top");
    const work = hero.getByRole("link", { name: "Work", exact: true });
    const touch = hero.getByRole("link", { name: "Get in touch" });
    expect(await style(work, "background-color")).toBe(ACCENT);
    expect(await style(work, "color")).toBe("rgb(27, 20, 9)");
    expect(await style(work, "border-top-left-radius")).toBe("12px");
    expect((await box(work)).h).toBe(40);
    expect((await box(touch)).h).toBe(40);
    expect((await box(touch)).x - ((await box(work)).x + (await box(work)).w)).toBe(24);
    await expect(work).toHaveAttribute("href", "#work");
    await expect(touch).toHaveAttribute("href", "#contact");

    const scroll = hero.getByText("Scroll", { exact: true });
    expect(await box(scroll)).toMatchObject({ x: 64, y: 900 - 40 - 16 });
  });

  test("the name is the largest contentful paint, and it is text", async ({ page }) => {
    await page.goto("/");
    const largest = await page.evaluate(
      () =>
        new Promise<string>((done) => {
          new PerformanceObserver((list) => {
            const entries = list.getEntries() as (PerformanceEntry & { element?: Element })[];
            done(entries[entries.length - 1]?.element?.tagName ?? "");
          }).observe({ type: "largest-contentful-paint", buffered: true });
        }),
    );
    expect(largest).toBe("H1");
  });

  test("about: the render's frame at 64, 216 (720 by 760), the text column at 864, the second row at 1056", async ({ page }) => {
    await page.goto("/");
    await frame(page, "about", 56);
    const about = page.locator("#about");
    const title = about.getByRole("heading", { level: 2 });
    await expect(title).toHaveText("About");
    expect(await box(title)).toMatchObject({ x: 64, y: 120 });
    expect(await style(title, "font-size")).toBe("48px");

    const render = about.locator("[data-render]");
    expect(await box(render)).toEqual({ x: 64, y: 216, w: 720, h: 760 });
    expect(await style(render, "border-top-left-radius")).toBe("20px");
    expect(await style(render, "background-color")).toBe(SURFACE);
    expect(await style(render, "box-shadow")).toContain("rgb(48, 52, 58) 0px 0px 0px 1px");
    await expect(render).toContainText("[placeholder: moshed 3D self-render · GLB]");

    const facts = about.getByText("Full-stack engineer at Insight Corp");
    expect(await box(facts)).toMatchObject({ x: 864, y: 216, w: 512 });
    expect(await style(facts, "font-size")).toBe("18px");
    expect(await style(facts.locator("[data-pending]"), "color")).toBe(INK_3);

    const signature = about.locator("[data-signature]");
    expect(await box(signature)).toMatchObject({ x: 864, w: 320, h: 110 });
    await expect(about.getByText("[placeholder: signature vector]")).toBeVisible();

    await expect(about.getByRole("heading", { level: 3, name: "Now" })).toBeVisible();
    await expect(about.getByRole("listitem")).toHaveCount(4);
    const date = about.getByRole("listitem").first().getByText("2026-11");
    expect(await style(date, "font-variant-numeric")).toContain("tabular-nums");

    const clip = about.locator("[data-clip]");
    const clipBox = await box(clip);
    expect(clipBox).toMatchObject({ x: 64, y: 1056 });
    near(clipBox.w / clipBox.h, 16 / 9, 0.01);
    expect(await style(clip, "background-color")).toBe(SURFACE_2);
    expect(await style(clip, "border-top-left-radius")).toBe("12px");
    await expect(about.getByText("AI doesn't replace the driver")).toBeVisible();

    const listening = about.locator("[data-listening]");
    expect((await box(listening)).y).toBeGreaterThan(1056);
    expect((await box(listening)).x + (await box(listening)).w).toBe(1376);
    await expect(listening).toContainText("[placeholder: track]");
  });

  test("the transport rests at zero: Play as text, a 2px track, tabular time", async ({ page }) => {
    await page.goto("/");
    const transport = page.locator("#about [data-transport]");
    await expect(transport.getByRole("button", { name: "Play" })).toBeDisabled();
    const seek = transport.getByRole("slider", { name: "Seek" });
    await expect(seek).toHaveAttribute("aria-valuenow", "0");
    await expect(seek).toHaveAttribute("aria-disabled", "true");
    expect((await box(seek.locator("span").first())).h).toBe(2);
    await expect(transport).toContainText("00:00 / 00:00");
  });

  test("work, under reduced motion: the windows stack at the content's width, and nothing travels", async ({ page }) => {
    await page.goto("/");
    await frame(page, "work", 56);
    const work = page.locator("#work");
    await expect(work.getByRole("heading", { level: 2, name: "Work" })).toBeVisible();
    const first = await box(work.locator('[data-window="input2pdf"]'));
    const second = await box(work.locator('[data-window="tabdeep"]'));
    expect(first).toMatchObject({ x: 64, w: 1312 });
    expect(second).toMatchObject({ x: 64, w: 1312, y: first.y + first.h + 32 });
    await expect(work.locator("[data-work-progress]")).toBeHidden();
    expect(await style(work.locator("[data-work-stage]"), "position")).toBe("static");
    expect(await work.locator("[data-work-track]").evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    // Inside, the strip's composition stays: the facts in their column, the capture beside them at 16:9.
    const capture = await box(work.locator('[data-window="input2pdf"] [data-capture]'));
    expect(capture.x).toBe(64 + 24 + 320 + 32);
    expect(Math.abs(capture.w / capture.h - 16 / 9)).toBeLessThan(0.02);
    // Nothing is in focus on a stack, so the pill names the section, not a window.
    await page.evaluate((y) => window.scrollTo(0, y), (await page.evaluate(() => window.scrollY)) + second.y - 200);
    const pill = page.getByRole("navigation", { name: "Primary" });
    await expect(pill).toContainText("Work");
    await expect(pill).not.toContainText("Input2PDF");
  });

  test("contact: the 7:4 card with the QR on limestone, the two secondary actions, the form, the links", async ({ page }) => {
    await page.goto("/");
    await frame(page, "contact", 56);
    const contact = page.locator("#contact");
    const card = contact.getByRole("group", { name: "Business card" });
    const at = await box(card);
    expect(at).toMatchObject({ x: 64, w: 560, h: 320 });
    expect(await style(card, "background-color")).toBe(SURFACE);
    expect(await style(card, "border-top-left-radius")).toBe("20px");
    await expect(card).toContainText("Sarmad Mir");
    await expect(card).toContainText("Software engineer");
    await expect(card).toContainText("[placeholder: email]");
    await expect(card).toContainText("sarmadmir.dev");
    expect(await box(card.locator("svg").first())).toMatchObject({ x: 64 + 32, y: at.y + 32, w: 32, h: 32 });

    const qr = card.getByRole("img", { name: "QR code for sarmadmir.dev" });
    expect(await box(qr)).toMatchObject({ w: 150, h: 150 });
    // Basalt on limestone whatever the theme, in a line-strong frame.
    expect(await style(qr, "fill")).toBe("rgb(31, 30, 27)");
    expect(await style(qr.locator(".."), "background-color")).toBe("rgb(235, 231, 224)");
    expect(await style(qr.locator("../.."), "box-shadow")).toContain("rgb(111, 116, 126) 0px 0px 0px 1px");

    const save = contact.getByRole("link", { name: "Save contact" });
    await expect(save).toHaveAttribute("href", "/sarmad-mir.vcf");
    await expect(save).toHaveAttribute("download", "");
    await expect(contact.getByRole("button", { name: "Copy email" })).toBeDisabled();

    for (const name of ["Name", "Email", "Message"]) await expect(contact.getByLabel(name, { exact: true })).toBeVisible();
    const field = contact.getByLabel("Name", { exact: true });
    expect((await box(field)).h).toBe(48);
    expect(await style(field, "background-color")).toBe(SURFACE_2);
    expect(await style(field, "border-top-color")).toBe("rgb(111, 116, 126)");
    expect(await style(field, "font-size")).toBe("16px");
    expect((await box(field)).x + (await box(field)).w).toBe(1376);
    expect(await style(contact.getByRole("button", { name: "Send" }), "background-color")).toBe(ACCENT);

    const links = contact.getByRole("list").last().getByRole("link");
    await expect(links).toHaveCount(3);
    expect(await style(links.first(), "color")).toBe("rgb(207, 169, 122)");
    await expect(links.first()).toHaveAttribute("href", "https://github.com/SarmadMir");
    await expect(links.nth(1)).toHaveAttribute("href", "https://www.linkedin.com/in/sarmadmir");
  });

  test("the saved contact is a vCard with the name, the role and the site", async ({ request }) => {
    const response = await request.get("/sarmad-mir.vcf");
    expect(response.ok()).toBe(true);
    const card = await response.text();
    expect(card.startsWith("BEGIN:VCARD")).toBe(true);
    expect(card).toContain("FN:Sarmad Mir");
    expect(card).toContain("TITLE:Software engineer");
    expect(card).toContain("URL:https://sarmadmir.dev");
  });

  test("the form: errors on blur say how to fix them; Sending, then Sent replaces it", async ({ page }) => {
    await page.route("**/api/contact", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 300));
      await route.fulfill({ json: { ok: true } });
    });
    await page.goto("/");
    const contact = page.locator("#contact");
    const email = contact.getByLabel("Email", { exact: true });
    await email.fill("visitor@");
    await contact.getByLabel("Message", { exact: true }).focus();
    await expect(email).toHaveAttribute("aria-invalid", "true");
    const problem = contact.getByText("Enter a full address, like name@domain.com.");
    await expect(problem).toBeVisible();
    await expect.poll(() => style(email, "border-top-color")).toBe("rgb(212, 145, 127)");
    expect(await style(problem, "color")).toBe("rgb(212, 145, 127)");
    await expect(email).toHaveAttribute("aria-describedby", (await problem.getAttribute("id"))!);

    // Send with fields missing: every problem is named and focus goes to the first.
    await contact.getByRole("button", { name: "Send" }).click();
    await expect(contact.getByText("Enter your name.")).toBeVisible();
    await expect(contact.getByText("Enter a message.")).toBeVisible();
    await expect(contact.getByLabel("Name", { exact: true })).toBeFocused();

    await contact.getByLabel("Name", { exact: true }).fill("Ada Lovelace");
    await email.fill("ada@example.com");
    await contact.getByLabel("Message", { exact: true }).fill("A site for the engine, by June.");
    // One live region is there from the start, empty, so the result is announced when it arrives.
    const live = contact.getByRole("status");
    await expect(live).toHaveCount(1);
    await expect(live).toBeEmpty();
    const height = (await box(contact)).h;
    await contact.getByRole("button", { name: "Send" }).click();
    await expect(contact.getByRole("button", { name: "Sending" })).toBeDisabled();
    const result = contact.locator("[data-contact-result]");
    await expect(result).toContainText("Sent");
    // The form and its focused button are gone: focus moves to the result, which sits inside the same live region.
    await expect(result).toBeFocused();
    await expect(live).toHaveCount(1);
    await expect(live.locator("[data-contact-result]")).toContainText("Sent");
    expect(await style(result.getByText("Sent"), "color")).toBe("rgb(143, 184, 166)");
    await expect(contact.getByLabel("Name", { exact: true })).toHaveCount(0);
    // Sent takes the form's place without the section closing up under the visitor.
    expect((await box(contact)).h).toBe(height);
  });

  test("the form: a failed send says so and keeps what was written", async ({ page }) => {
    await page.route("**/api/contact", (route) => route.fulfill({ status: 503, json: { ok: false, error: "not-configured" } }));
    await page.goto("/");
    const contact = page.locator("#contact");
    await contact.getByLabel("Name", { exact: true }).fill("Ada Lovelace");
    await contact.getByLabel("Email", { exact: true }).fill("ada@example.com");
    await contact.getByLabel("Message", { exact: true }).fill("A site for the engine, by June.");
    await contact.getByRole("button", { name: "Send" }).click();
    const result = contact.getByRole("alert");
    await expect(result).toContainText("Could not send.");
    expect(await style(result, "color")).toBe("rgb(212, 145, 127)");
    await expect(contact.getByLabel("Message", { exact: true })).toHaveValue("A site for the engine, by June.");
  });

  test("the form: too many messages says so, keeps what was written and offers Send again", async ({ page }) => {
    await page.route("**/api/contact", (route) =>
      route.fulfill({ status: 429, headers: { "retry-after": "300" }, json: { ok: false, error: "rate-limited" } }),
    );
    await page.goto("/");
    const contact = page.locator("#contact");
    await contact.getByLabel("Name", { exact: true }).fill("Ada Lovelace");
    await contact.getByLabel("Email", { exact: true }).fill("ada@example.com");
    await contact.getByLabel("Message", { exact: true }).fill("A site for the engine, by June.");
    await contact.getByRole("button", { name: "Send" }).click();
    const result = contact.getByRole("alert");
    await expect(result).toHaveText("Too many messages from here. Try again in a few minutes.");
    expect(await style(result, "color")).toBe("rgb(212, 145, 127)");
    await expect(contact.getByLabel("Message", { exact: true })).toHaveValue("A site for the engine, by June.");
    await expect(contact.getByRole("button", { name: "Send" })).toBeEnabled();
  });

  test("the endpoint refuses what the form would, and without its keys reports that it cannot send", async ({ request }) => {
    const own = { Origin: new URL(test.info().project.use.baseURL!).origin };
    const bad = await request.post("/api/contact", { headers: own, data: { name: "", email: "nope", message: "" } });
    expect(bad.status()).toBe(400);
    expect((await bad.json()).errors).toMatchObject({ email: "Enter a full address, like name@domain.com." });

    const unset = await request.post("/api/contact", { headers: own, data: { name: "Ada", email: "ada@example.com", message: "Hello." } });
    expect(unset.status()).toBe(503);
    expect(await unset.json()).toEqual({ ok: false, error: "not-configured" });

    // The field no person sees: accepted and dropped.
    const bot = await request.post("/api/contact", { headers: own, data: { name: "x", email: "x@y.z", message: "x", company: "Acme" } });
    expect(bot.status()).toBe(200);

    // Not from this site, not JSON, not an object: refused whatever else is right.
    const body = { name: "Ada", email: "ada@example.com", message: "Hello." };
    const foreign = await request.post("/api/contact", { headers: { Origin: "https://evil.example" }, data: body });
    expect(foreign.status()).toBe(403);
    const plain = await request.post("/api/contact", {
      headers: { ...own, "Content-Type": "text/plain" },
      data: JSON.stringify(body),
    });
    expect(plain.status()).toBe(415);
    const nothing = await request.post("/api/contact", { headers: { ...own, "Content-Type": "application/json" }, data: "null" });
    expect(nothing.status()).toBe(400);
  });

  test("the page reads as one outline: one h1, the four sections, the windows", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 2 })).toHaveText(["About", "Work", "Play", "Contact"]);
    await expect(page.locator("#work").getByRole("heading", { level: 3 })).toHaveText(["Input2PDF", "TabDeep"]);
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.locator("#play").getByRole("heading", { level: 3 })).toHaveText(["Basketball", "Chess"]);
    await expect(page.locator("#play")).toContainText("[placeholder");
    // Nothing is wider than the page.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1440);
  });
});

/** How many lines a piece of text is set on. */
const lines = (locator: Locator) =>
  locator.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return new Set([...range.getClientRects()].filter((rect) => rect.width > 0).map((rect) => Math.round(rect.top))).size;
  });

test.describe("1024, dark: the narrowest two-column frame", () => {
  test.use({ viewport: { width: 1024, height: 768 }, colorScheme: "dark" });

  test("contact: the card keeps its name on one line and its mark whole and square, never under 16px", async ({ page }) => {
    await page.goto("/");
    await frame(page, "contact", 56);
    const card = page.locator("#contact").getByRole("group", { name: "Business card" });
    const mark = await box(card.locator("svg").first());
    expect(mark.w).toBeGreaterThanOrEqual(16);
    expect(mark.h).toBe(mark.w);
    expect(await lines(card.getByText("Sarmad Mir", { exact: true }))).toBe(1);
    expect(await lines(card.getByText("Software engineer", { exact: true }))).toBe(1);
    // Everything on the card is inside it.
    const outer = await box(card);
    for (const text of ["sarmadmir.dev", "Scan for the site"]) {
      const inner = await box(card.getByText(text, { exact: true }));
      expect(inner.y + inner.h, text).toBeLessThanOrEqual(outer.y + outer.h);
    }
  });
});

test.describe("1440, dark, motion on: the strip as the mockup draws it, before it travels", () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark", reducedMotion: "no-preference" });

  test("work: the first window at 64, 96 (1040 by 744), the next one showing at the right edge", async ({ page }) => {
    await page.goto("/");
    await frame(page, "work", 0);
    const work = page.locator("#work");
    await expect(work.getByRole("heading", { level: 2, name: "Work" })).toBeAttached();
    await expect(work).toHaveAttribute("data-current", "input2pdf");
    const first = work.locator('[data-window="input2pdf"]');
    // Once it has arrived (it opens from 96%).
    await expect.poll(() => box(first), { timeout: 10_000 }).toEqual({ x: 64, y: 96, w: 1040, h: 744 });
    expect(await style(first, "border-top-left-radius")).toBe("20px");
    expect(await style(first, "background-color")).toBe(SURFACE);

    const bar = first.locator("header");
    expect((await box(bar)).h).toBe(32);
    expect(await style(bar, "background-color")).toBe(SURFACE_2);
    await expect(bar).toContainText("01 / 02");

    const title = first.getByRole("heading", { level: 3, name: "Input2PDF" });
    expect(await box(title)).toMatchObject({ x: 64 + 24, y: 96 + 32 + 24 });
    expect(await style(title, "font-size")).toBe("48px");
    await expect(first.getByText("Problem", { exact: true })).toBeVisible();
    await expect(first.getByText("What was built", { exact: true })).toBeVisible();
    await expect(first.getByText("Next.js · TypeScript · Tailwind v4 · GSAP")).toBeVisible();

    const live = first.getByRole("link", { name: /Open live site/ });
    expect(await style(live, "background-color")).toBe(ACCENT);
    await expect(live).toHaveAttribute("href", "https://input2pdfsolution.com");
    await expect(live).toHaveAttribute("target", "_blank");
    near((await box(live)).y + (await box(live)).h, 96 + 744 - 24);

    const capture = first.locator("[data-capture]");
    expect((await box(capture)).x).toBe(64 + 24 + 320 + 32);
    expect((await box(capture)).x + (await box(capture)).w).toBe(64 + 1040 - 24);

    expect((await box(work.locator('[data-window="tabdeep"]'))).x).toBe(64 + 1040 + 32);
    const progress = work.locator("[data-work-progress]");
    near((await box(progress)).y, 860);
    await expect(progress).toContainText("01 / 02");
    await expect(progress).toContainText("Scroll to travel");
  });
});

test.describe("1440, light", () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });

  test("limestone: the same layouts in the light values", async ({ page }) => {
    await page.goto("/");
    expect(await style(page.locator("body"), "background-color")).toBe("rgb(235, 231, 224)");
    expect(await style(page.getByRole("heading", { level: 1 }), "color")).toBe("rgb(31, 30, 27)");
    expect(await style(page.locator("#top").getByRole("link", { name: "Work", exact: true }), "background-color")).toBe("rgb(166, 124, 76)");

    await frame(page, "contact", 56);
    const contact = page.locator("#contact");
    const card = contact.getByRole("group", { name: "Business card" });
    expect(await box(card)).toMatchObject({ x: 64, w: 560, h: 320 });
    expect(await style(card, "background-color")).toBe("rgb(245, 242, 237)");
    expect(await style(card, "box-shadow")).toContain("rgb(209, 203, 193) 0px 0px 0px 1px");
    const qr = card.getByRole("img", { name: "QR code for sarmadmir.dev" });
    expect(await style(qr.locator(".."), "background-color")).toBe("rgb(235, 231, 224)");
    expect(await style(qr.locator("../.."), "box-shadow")).toContain("rgb(129, 123, 114) 0px 0px 0px 1px");
    const field = contact.getByLabel("Email", { exact: true });
    expect(await style(field, "background-color")).toBe("rgb(225, 220, 211)");
    expect(await style(field, "border-top-color")).toBe("rgb(129, 123, 114)");
    expect(await style(contact.getByRole("list").last().getByRole("link").first(), "color")).toBe("rgb(107, 76, 37)");
  });
});

test.describe("375", () => {
  test.use({ viewport: { width: 375, height: 812 }, colorScheme: "dark" });

  test("hero: one column on a 16px gutter, the name at 52px, the actions splitting the width at 48px", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    const name = page.getByRole("heading", { level: 1 });
    expect(await style(name, "font-size")).toBe("52px");
    expect((await box(name)).x).toBe(16);
    const hero = page.locator("#top");
    const work = await box(hero.getByRole("link", { name: "Work", exact: true }));
    const touch = await box(hero.getByRole("link", { name: "Get in touch" }));
    expect([work.h, touch.h]).toEqual([48, 48]);
    near(work.w, touch.w, 1);
    near(touch.x - (work.x + work.w), 12, 1);
    near(touch.x + touch.w, 375 - 16, 1);
    // The block is centred in the screen and clear of the bottom bar.
    const top = (await box(name)).y;
    const bottom = work.y + work.h;
    near((top + bottom) / 2, 406, 3);
    expect(bottom).toBeLessThan(812 - 24 - 56);
    await expect(hero.getByText("Scroll", { exact: true })).toBeHidden();
  });

  test("about: the mockup's order, top to bottom", async ({ page }) => {
    await page.goto("/");
    const about = page.locator("#about");
    expect(await style(about.getByRole("heading", { level: 2 }), "font-size")).toBe("36px");
    const render = await box(about.locator("[data-render]"));
    expect(render).toMatchObject({ x: 16, w: 343, h: 320 });
    const order = [
      (await box(about.getByRole("heading", { level: 2 }))).y,
      render.y,
      (await box(about.getByText("Full-stack engineer at Insight Corp"))).y,
      (await box(about.locator("[data-signature]"))).y,
      (await box(about.getByRole("heading", { level: 3, name: "Now" }))).y,
      (await box(about.locator("[data-clip]"))).y,
      (await box(about.locator("[data-listening]"))).y,
    ];
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect((await box(about.locator("[data-signature]"))).w).toBe(280);
    const clip = await box(about.locator("[data-clip]"));
    near(clip.w, 343);
    near(clip.h, 193);
  });

  test("work: windows stack at full width, 16px apart; inside, the capture leads and the link is full width", async ({ page }) => {
    await page.goto("/");
    const work = page.locator("#work");
    await expect(work.getByRole("heading", { level: 2, name: "Work" })).toBeVisible();
    const first = work.locator('[data-window="input2pdf"]');
    const second = work.locator('[data-window="tabdeep"]');
    const a = await box(first);
    const b = await box(second);
    expect([a.x, a.w, b.x, b.w]).toEqual([16, 343, 16, 343]);
    expect(b.y - (a.y + a.h)).toBe(16);
    expect(await style(first.getByRole("heading", { level: 3 }), "font-size")).toBe("36px");
    const order = [
      (await box(first.getByRole("heading", { level: 3 }))).y,
      (await box(first.locator("[data-capture]"))).y,
      (await box(first.getByText("Problem", { exact: true }))).y,
      (await box(first.getByText("Stack", { exact: true }))).y,
      (await box(first.getByRole("link", { name: /Open live site/ }))).y,
    ];
    expect(order).toEqual([...order].sort((x, y) => x - y));
    expect(await box(first.getByRole("link", { name: /Open live site/ }))).toMatchObject({ x: 32, w: 311, h: 48 });
    await expect(work.locator("[data-work-progress]")).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  });

  test("contact: the card keeps 7:4 at full width; fields are 48px with 16px text; every target is 44px or more", async ({ page }) => {
    await page.goto("/");
    const contact = page.locator("#contact");
    const card = contact.getByRole("group", { name: "Business card" });
    expect(await box(card)).toMatchObject({ x: 16, w: 343, h: 196 });
    expect(await style(card.getByText("Sarmad Mir"), "font-size")).toBe("24px");
    expect(await box(card.getByRole("img", { name: "QR code for sarmadmir.dev" }))).toMatchObject({ w: 100, h: 100 });
    const save = await box(contact.getByRole("link", { name: "Save contact" }));
    const copy = await box(contact.getByRole("button", { name: "Copy email" }));
    expect([save.h, copy.h]).toEqual([48, 48]);
    near(save.w, copy.w, 1);
    const email = contact.getByLabel("Email", { exact: true });
    expect((await box(email)).h).toBe(48);
    expect(await style(email, "font-size")).toBe("16px");
    expect(await box(contact.getByRole("button", { name: "Send" }))).toMatchObject({ x: 16, w: 343, h: 48 });
    for (const link of await contact.getByRole("list").last().getByRole("link").all()) {
      expect((await box(link)).h).toBeGreaterThanOrEqual(44);
    }
    // The last section clears the bottom bar.
    const bottom = await page.evaluate(() => document.querySelector("main")!.getBoundingClientRect().bottom + window.scrollY);
    const lastLink = await page.evaluate(() => {
      const links = document.querySelectorAll("#contact a");
      return links[links.length - 1].getBoundingClientRect().bottom + window.scrollY;
    });
    expect(bottom - lastLink).toBeGreaterThanOrEqual(56 + 24);
  });
});

test.describe("contact links: hit targets", () => {
  for (const [width, height, minimum] of [
    [1440, 900, 24],
    [1024, 768, 24],
    [375, 812, 48],
  ] as const) {
    test(`${width}: each of the direct links is at least 24px square${minimum === 48 ? ", 48px tall" : ""}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto("/");
      const links = page.locator("#contact ul a");
      await expect(links).toHaveCount(3);
      for (const link of await links.all()) {
        const target = await box(link);
        expect(target.h, await link.innerText()).toBeGreaterThanOrEqual(minimum);
        expect(target.w, await link.innerText()).toBeGreaterThanOrEqual(24);
      }
    });
  }
});

test.describe("contact form without script", () => {
  test("Send posts to the endpoint: the fields never reach the URL and the visitor lands on a page", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    await pastBoot(context);
    const page = await context.newPage();
    try {
      await page.goto("/");
      const contact = page.locator("#contact");
      await contact.getByLabel("Name").fill("Ada Lovelace");
      await contact.getByLabel("Email", { exact: true }).fill("ada@example.com");
      await contact.getByLabel("Message").fill("A site for the engine, by June.");
      await contact.getByRole("button", { name: "Send" }).click();
      await page.waitForURL(/\/contact\/(sent|not-sent)$/);
      expect(page.url()).not.toMatch(/Ada|ada%40|ada@|name=|email=|message=/);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("link", { name: /back/i })).toHaveAttribute("href", "/#contact");
    } finally {
      await context.close();
    }
  });
});
