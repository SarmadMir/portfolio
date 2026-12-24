import { expect, test, type Page } from "./fixtures";

/**
 * Play: two games the visitor can play. Each loads only when its beat is near,
 * takes the room it reserved, and works from the keyboard.
 */

async function bring(page: Page, beat: string) {
  await page.evaluate((name) => {
    const element = document.querySelector(`[data-beat="${name}"]`)!;
    const rect = element.getBoundingClientRect();
    window.scrollTo(0, rect.top + window.scrollY + rect.height / 2 - window.innerHeight / 2);
  }, beat);
}

for (const [label, viewport] of [
  ["1440", { width: 1440, height: 900 }],
  ["375", { width: 375, height: 812 }],
] as const) {
  test.describe(`${label}`, () => {
    test.use({ viewport, colorScheme: "dark", reducedMotion: "reduce" });

    test("a game is fetched when its beat is near, and takes exactly the room it reserved", async ({ page }) => {
      await page.goto("/");
      const games = ["basketball", "chess"] as const;
      const reserved: Record<string, number> = {};
      for (const game of games) {
        const slot = page.locator(`[data-game="${game}"]`);
        await expect(slot).toHaveAttribute("data-loaded", "false");
        reserved[game] = await slot.evaluate((el) => el.getBoundingClientRect().height);
      }
      // Watch the slots' heights from now on: the frame must hold while a game's chunk is on its way.
      await page.evaluate(() => {
        const seen: Record<string, number[]> = {};
        (window as unknown as { __heights: Record<string, number[]> }).__heights = seen;
        for (const slot of document.querySelectorAll<HTMLElement>("[data-game]")) {
          const name = slot.dataset.game!;
          seen[name] = [];
          new ResizeObserver(() => seen[name].push(slot.getBoundingClientRect().height)).observe(slot);
        }
      });
      for (const game of games) {
        const slot = page.locator(`[data-game="${game}"]`);
        await bring(page, game);
        await expect(slot).toHaveAttribute("data-loaded", "true");
        await expect(slot.getByRole("button", { name: `Play ${game}` })).toBeVisible();
        const taken = await slot.evaluate((el) => el.getBoundingClientRect().height);
        expect(Math.abs(taken - reserved[game]!)).toBeLessThanOrEqual(1);
      }
      const heights = await page.evaluate(() => (window as unknown as { __heights: Record<string, number[]> }).__heights);
      for (const game of games) {
        for (const height of heights[game]!) expect(Math.abs(height - reserved[game]!), `${game} was ${height}px tall at some point`).toBeLessThanOrEqual(1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
    });

    test("basketball: Play, aim with the arrows, shoot with space, and the shot is counted", async ({ page }) => {
      await page.goto("/");
      await bring(page, "basketball");
      const beat = page.locator('[data-beat="basketball"]');
      await expect(beat.getByText("MADE 00 · SHOTS 00")).toBeVisible();
      await expect(beat.getByRole("button", { name: "Reset" })).toBeDisabled();
      await beat.getByRole("button", { name: "Play basketball" }).click();
      await expect(beat.locator("canvas")).toBeFocused();
      await page.keyboard.press("ArrowUp");
      await page.keyboard.press("Space");
      await expect(beat.getByText(/SHOTS 01/)).toBeVisible();
      await beat.getByRole("button", { name: "Reset" }).click();
      await expect(beat.getByText("MADE 00 · SHOTS 00")).toBeVisible();
    });

    test("basketball: an arrow key puts the aim in the live region", async ({ page }) => {
      await page.goto("/");
      await bring(page, "basketball");
      const beat = page.locator('[data-beat="basketball"]');
      await beat.getByRole("button", { name: "Play basketball" }).click();
      await expect(beat.locator("canvas")).toBeFocused();
      const live = beat.locator('[aria-live="polite"]');
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      await expect(live).toHaveText("Angle 54 degrees, power 88 percent");
      await page.keyboard.press("ArrowUp");
      await expect(live).toContainText("Angle");
    });

    test("chess: a pawn moves, Black answers, Reset puts the pieces back", async ({ page }) => {
      await page.goto("/");
      await bring(page, "chess");
      const beat = page.locator('[data-beat="chess"]');
      const board = beat.getByRole("group", { name: "Chess board" });
      await expect(beat.getByText("Press Play to start")).toBeVisible();
      await beat.getByRole("button", { name: "Play chess" }).click();
      await expect(beat.locator('[aria-live="polite"]')).toHaveText("Your move.");

      await board.getByRole("button", { name: "e2, white pawn" }).click();
      await expect(board.getByRole("button", { name: "e4, empty, legal move" })).toBeVisible();
      await board.getByRole("button", { name: "e4, empty, legal move" }).click();
      await expect(board.getByRole("button", { name: /^e4, white pawn/ })).toBeVisible();

      // Black replies: sixteen black pieces, and no longer all on their first squares.
      await expect(beat.locator('[aria-live="polite"]')).toHaveText(/Your move\.$/, { timeout: 10_000 });
      const home = await board.getByRole("button", { name: /^[a-h][78], black / }).count();
      expect(home).toBe(15);

      await beat.getByRole("button", { name: "Reset" }).click();
      await expect(board.getByRole("button", { name: "e2, white pawn" })).toBeVisible();
      await expect(board.getByRole("button", { name: /^[a-h][78], black / })).toHaveCount(16);
    });

    test("tabbing from the top reaches Play basketball, then Play chess, with no scroll first, and nothing is fetched while the games are far", async ({ page }) => {
      await page.goto("/");
      await page.waitForLoadState("networkidle");
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      const scripts: string[] = [];
      page.on("request", (request) => {
        if (request.resourceType() === "script") scripts.push(request.url());
      });
      const names: string[] = [];
      for (let i = 0; i < 150 && names.length < 2; i++) {
        await page.keyboard.press("Tab");
        const name = await page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? "");
        if (name === "Play basketball" || name === "Play chess") names.push(name);
        // Nothing of either game is fetched while Tab is still on its way and the beat is far
        // (GameSlot's NEAR: 600px past the viewport). Once focus scrolls the page near, it may load.
        const far = await page.evaluate(() => document.querySelector('[data-game="basketball"]')!.getBoundingClientRect().top > window.innerHeight + 600);
        if (names.length === 0 && far) {
          expect(await page.locator("[data-game] canvas, [data-game] [role=group]").count()).toBe(0);
        }
      }
      expect(names).toEqual(["Play basketball", "Play chess"]);
      // Reaching the controls fetched the chunks (near or focus), and the controls were in the page without them.
      await expect(page.locator('[data-game="chess"]')).toHaveAttribute("data-loaded", "true");
      expect(scripts.length).toBeGreaterThan(0);
    });

    for (const game of ["basketball", "chess"] as const) {
      test(`${game}: Enter on the start control starts the game with focus inside it and nothing moves`, async ({ page }) => {
        await page.goto("/");
        await page.waitForLoadState("networkidle");
        const slot = page.locator(`[data-game="${game}"]`);
        const control = slot.getByRole("button", { name: `Play ${game}` });
        await expect(slot).toHaveAttribute("data-loaded", "false");
        await control.focus();
        await expect(slot).toHaveAttribute("data-loaded", "true");
        const before = await slot.evaluate((el) => el.getBoundingClientRect().height);
        const box = await control.boundingBox();
        await page.keyboard.press("Enter");
        await expect(slot).toHaveAttribute("data-started", "true");
        await expect(slot.getByRole("button", { name: `Play ${game}` })).toHaveCount(0);
        await expect
          .poll(() => page.evaluate((name) => document.querySelector(`[data-game="${name}"]`)!.contains(document.activeElement) && document.activeElement !== document.body, game))
          .toBe(true);
        const after = await slot.evaluate((el) => el.getBoundingClientRect().height);
        expect(Math.abs(after - before)).toBeLessThanOrEqual(1);
        expect(box).not.toBeNull();
      });
    }

    test("basketball: Cmd+R and Ctrl+R are left to the browser; a bare R still resets", async ({ page }) => {
      await page.goto("/");
      const beat = page.locator('[data-beat="basketball"]');
      await beat.getByRole("button", { name: "Play basketball" }).focus();
      await page.keyboard.press("Enter");
      await expect(beat.locator("canvas")).toBeFocused();
      await page.evaluate(() => {
        const log: { key: string; prevented: boolean }[] = [];
        (window as unknown as { __keys: typeof log }).__keys = log;
        window.addEventListener("keydown", (event) => log.push({ key: `${event.metaKey ? "meta+" : ""}${event.ctrlKey ? "ctrl+" : ""}${event.key}`, prevented: event.defaultPrevented }));
      });
      await page.keyboard.press("Control+r");
      await page.keyboard.press("Meta+r");
      await page.keyboard.press("r");
      const log = await page.evaluate(() => (window as unknown as { __keys: { key: string; prevented: boolean }[] }).__keys);
      expect(log.find((entry) => entry.key === "ctrl+r")?.prevented).toBe(false);
      expect(log.find((entry) => entry.key === "meta+r")?.prevented).toBe(false);
      expect(log.find((entry) => entry.key === "r")?.prevented).toBe(true);
    });

    test("basketball: the canvas is an application region and shows a focus ring", async ({ page }) => {
      await page.goto("/");
      const beat = page.locator('[data-beat="basketball"]');
      await beat.getByRole("button", { name: "Play basketball" }).focus();
      await page.keyboard.press("Enter");
      const canvas = beat.locator("canvas");
      await expect(canvas).toHaveAttribute("role", "application");
      await expect(canvas).toBeFocused();
      const outline = await canvas.evaluate((el) => {
        const style = getComputedStyle(el);
        return { width: parseFloat(style.outlineWidth), offset: parseFloat(style.outlineOffset) };
      });
      expect(outline.width).toBeGreaterThan(0);
      expect(outline.offset).toBeLessThanOrEqual(-1);
    });

    test("chess: Black's reply is announced in words, and a refused move says so", async ({ page }) => {
      await page.goto("/");
      const beat = page.locator('[data-beat="chess"]');
      const board = beat.getByRole("group", { name: "Chess board" });
      await beat.getByRole("button", { name: "Play chess" }).focus();
      await page.keyboard.press("Enter");
      const live = beat.locator("[aria-live=polite]");
      await board.getByRole("button", { name: "e2, white pawn" }).click();
      await board.getByRole("button", { name: "e5, empty" }).click();
      await expect(live).toHaveText("That move is not allowed. Your move.");
      await board.getByRole("button", { name: "e2, white pawn" }).click();
      await expect(live).toHaveText("Your move.");
      await board.getByRole("button", { name: "e4, empty, legal move" }).click();
      await expect(live).toHaveText(/^Black(?: played (?:pawn|knight|bishop|queen|rook|king) to|'s (?:pawn|knight|bishop|queen|rook|king) took the \w+ on) [a-h][1-8]\. Your move\.$/, { timeout: 10_000 });
    });

    test("chess from the keyboard: arrows move the cursor, Enter picks and places", async ({ page }) => {
      await page.goto("/");
      await bring(page, "chess");
      const beat = page.locator('[data-beat="chess"]');
      const board = beat.getByRole("group", { name: "Chess board" });
      await beat.getByRole("button", { name: "Play chess" }).click();
      await board.getByRole("button", { name: "e2, white pawn" }).focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("ArrowUp");
      await page.keyboard.press("ArrowUp");
      await expect(board.getByRole("button", { name: "e4, empty, legal move" })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(board.getByRole("button", { name: /^e4, white pawn/ })).toBeVisible();
    });
  });
}

/**
 * The story, motion on: as a game's window comes into view its title screen
 * plays the beat (the free throw's shot, the board's opening), scrubbed by the
 * scroll, and the start control appears for the visitor's turn.
 */

/** Scrolls to a point of a beat's story, from where the page says it starts and ends (story.ts publishes both). */
async function toStory(page: Page, game: string, progress: number) {
  const beat = page.locator(`[data-beat="${game}"]`);
  await expect(beat).toHaveAttribute("data-story-end", /\d+/, { timeout: 15_000 });
  await beat.evaluate((element, p) => {
    const start = Number(element.dataset.storyStart);
    const end = Number(element.dataset.storyEnd);
    window.scrollTo(0, Math.round(start + (end - start) * p));
  }, progress);
}

const startControl = (page: Page, game: string) => page.getByRole("button", { name: `Play ${game}` });
const square = (page: Page, id: string) => page.locator(`[data-piece="${id}"]`).getAttribute("data-square");

for (const [label, viewport] of [
  ["1440", { width: 1440, height: 900 }],
  ["375", { width: 375, height: 812 }],
] as const) {
  test.describe(`${label}, motion on: the story`, () => {
    test.use({ viewport, colorScheme: "dark", reducedMotion: "no-preference" });

    test("basketball: the shot plays as the page reaches it, the turn is the visitor's, and scrolling back rewinds it", async ({ page }) => {
      await page.goto("/");
      const beat = page.locator('[data-beat="basketball"]');
      await expect(beat).toHaveAttribute("data-story", "on", { timeout: 15_000 });
      const canvas = page.locator('[data-game="basketball"] canvas');

      await toStory(page, "basketball", 0.15);
      await expect(canvas).toHaveAttribute("data-demo", "aim", { timeout: 10_000 });
      await expect(beat).toHaveAttribute("data-step", "0");
      await expect.poll(() => startControl(page, "basketball").evaluate((el) => getComputedStyle(el.closest("[data-game-start]")!).opacity)).toBe("0");

      await toStory(page, "basketball", 0.6);
      await expect(canvas).toHaveAttribute("data-demo", "shot");
      await expect(beat).toHaveAttribute("data-step", "1");

      await toStory(page, "basketball", 1);
      await expect(canvas).toHaveAttribute("data-demo", "turn");
      await expect(beat).toHaveAttribute("data-step", "2");
      await expect.poll(() => startControl(page, "basketball").evaluate((el) => getComputedStyle(el.closest("[data-game-start]")!).opacity)).toBe("1");

      await toStory(page, "basketball", 0.15);
      await expect(canvas).toHaveAttribute("data-demo", "aim");
    });

    test("chess: the opening plays a move at a time, and Play sends every piece home", async ({ page }) => {
      await page.goto("/");
      await expect(page.locator('[data-beat="chess"]')).toHaveAttribute("data-story", "on", { timeout: 15_000 });

      await toStory(page, "chess", 0.1);
      await expect.poll(() => square(page, "wp-e2"), { timeout: 10_000 }).toBe("e2");

      await toStory(page, "chess", 1);
      await expect.poll(() => square(page, "wp-e2")).toBe("e4");
      expect(await square(page, "wn-g1")).toBe("f3");
      expect(await square(page, "wb-f1")).toBe("c4");
      expect(await square(page, "bb-f8")).toBe("c5");

      await startControl(page, "chess").click();
      await expect.poll(() => square(page, "wp-e2")).toBe("e2");
      expect(await square(page, "bb-f8")).toBe("f8");
      // A started game is the visitor's: the story no longer moves it.
      await toStory(page, "chess", 0.6);
      await page.waitForTimeout(300);
      expect(await square(page, "wp-e2")).toBe("e2");
    });

    test("each story ends with its game in the middle of the screen, where the visitor's turn begins", async ({ page }) => {
      await page.goto("/");
      for (const game of ["basketball", "chess"]) {
        await expect(page.locator(`[data-beat="${game}"]`)).toHaveAttribute("data-story", "on", { timeout: 15_000 });
        await toStory(page, game, 1);
        const centre = await page.locator(`[data-game="${game}"]`).evaluate((element) => {
          const rect = element.getBoundingClientRect();
          return rect.top + rect.height / 2 - window.innerHeight / 2;
        });
        expect(Math.abs(centre), `${game}: the game's centre is ${Math.round(centre)}px from the screen's`).toBeLessThanOrEqual(2);
      }
    });

    test("the start control is reachable mid-story: it shows when focused", async ({ page }) => {
      await page.goto("/");
      await expect(page.locator('[data-beat="basketball"]')).toHaveAttribute("data-story", "on", { timeout: 15_000 });
      await toStory(page, "basketball", 0.1);
      const control = startControl(page, "basketball");
      await control.focus();
      await expect.poll(() => control.evaluate((el) => getComputedStyle(el.closest("[data-game-start]")!).opacity)).toBe("1");
    });
  });
}

test.describe("1440, motion on: the story's playhead", () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark", reducedMotion: "no-preference" });

  test("a rail beside the words fills with the story", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator('[data-beat="chess"]')).toHaveAttribute("data-story", "on", { timeout: 15_000 });
    const rail = page.locator('[data-beat="chess"] [data-story-rail]');
    await toStory(page, "chess", 0.5);
    await expect.poll(() => rail.evaluate((el) => getComputedStyle(el).scale)).toMatch(/^1 0\.4|^1 0\.5/);
    await toStory(page, "chess", 1);
    await expect.poll(() => rail.evaluate((el) => getComputedStyle(el).scale)).toBe("1");
    expect(await rail.evaluate((el) => getComputedStyle(el.parentElement!).display)).not.toBe("none");
  });
});

/** How light a colour is, 0 to 1 (relative luminance of an rgb() string). */
const luminance = (colour: string) => {
  const [r, g, b] = (colour.match(/[\d.]+/g) ?? []).slice(0, 3).map((n) => Number(n) / 255);
  const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
};

for (const colorScheme of ["dark", "light"] as const) {
  test.describe(`chess, ${colorScheme}: the pieces`, () => {
    test.use({ viewport: { width: 1440, height: 900 }, colorScheme, reducedMotion: "reduce" });

    test("White's pieces are the light ones and Black's the dark ones, as the board says who is who", async ({ page }) => {
      await page.goto("/");
      await page.locator('[data-game="chess"]').scrollIntoViewIfNeeded();
      await expect(page.locator('[data-game="chess"]')).toHaveAttribute("data-loaded", "true");
      const fill = (id: string) => page.locator(`[data-piece="${id}"] path`).evaluate((path) => getComputedStyle(path).fill);
      await expect.poll(() => fill("wk-e1"), { timeout: 10_000 }).toMatch(/^rgb/);
      for (const type of ["k", "q", "p"]) {
        const [white, black] = [await fill(type === "p" ? "wp-e2" : `w${type}-${type === "k" ? "e1" : "d1"}`), await fill(type === "p" ? "bp-e7" : `b${type}-${type === "k" ? "e8" : "d8"}`)];
        expect(luminance(white), `${type}: white ${white} against black ${black}`).toBeGreaterThan(luminance(black));
      }
    });
  });
}

test.describe("375, reduced motion: no story", () => {
  test.use({ viewport: { width: 375, height: 812 }, colorScheme: "dark", reducedMotion: "reduce" });

  test("the title screens are still: the start position and the start control, wherever the page is", async ({ page }) => {
    await page.goto("/");
    await page.locator('[data-game="chess"]').scrollIntoViewIfNeeded();
    await expect(page.locator('[data-game="chess"]')).toHaveAttribute("data-loaded", "true");
    await expect.poll(() => square(page, "wp-e2"), { timeout: 10_000 }).toBe("e2");
    await expect(page.locator('[data-beat="chess"]')).not.toHaveAttribute("data-story", /.*/);
    expect(await startControl(page, "chess").evaluate((el) => getComputedStyle(el.closest("[data-game-start]")!).opacity)).toBe("1");
    expect(await page.locator('[data-beat="chess"] [data-story-rail]').evaluate((el) => getComputedStyle(el.parentElement!).display)).toBe("none");
  });
});

test.describe("375, a finger, motion on: the page scrolls past the games until one is played", () => {
  test.use({ viewport: { width: 375, height: 812 }, colorScheme: "dark", reducedMotion: "no-preference", hasTouch: true, isMobile: true });

  test("a swipe that starts on the basketball game scrolls the page while its story runs; once played, the game takes the finger", async ({ page, context }) => {
    await page.goto("/");
    await expect(page.locator('[data-beat="basketball"]')).toHaveAttribute("data-story", "on", { timeout: 15_000 });
    // Whether this browser can scroll a page by a synthesized touch at all (some headless builds cannot): a swipe off any game.
    const cdp = await context.newCDPSession(page);
    const swipe = async (x: number, y: number) => {
      const before = await page.evaluate(() => window.scrollY);
      await cdp.send("Input.synthesizeScrollGesture", { x, y, yDistance: -300, gestureSourceType: "touch", speed: 800 });
      await page.waitForTimeout(300);
      return (await page.evaluate(() => window.scrollY)) - before;
    };
    const offGame = await swipe(8, 8);

    await toStory(page, "basketball", 0.4);
    const canvas = page.locator('[data-game="basketball"] canvas');
    await expect(canvas).toHaveAttribute("data-demo", /.+/, { timeout: 10_000 });

    // What decides it: nothing from the canvas up to the page stops a vertical pan (touch-action is the intersection of the chain).
    const blocking = await canvas.evaluate((element) => {
      const found: string[] = [];
      for (let at: Element | null = element; at; at = at.parentElement) {
        const value = getComputedStyle(at).touchAction;
        if (!(value === "auto" || value === "manipulation" || value.includes("pan-y"))) found.push(`${at.tagName.toLowerCase()}: ${value}`);
      }
      return found;
    });
    expect(blocking).toEqual([]);

    // And the swipe itself, where synthesized touch scrolls at all.
    if (offGame > 100) {
      const box = (await canvas.boundingBox())!;
      expect(await swipe(Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2))).toBeGreaterThan(100);
    } else {
      test.info().annotations.push({ type: "skipped-step", description: `synthesized touch scrolls nothing here (${offGame}px off the game); the touch-action chain is the check` });
    }

    await startControl(page, "basketball").click();
    const stage = canvas.locator("..");
    await expect.poll(() => stage.evaluate((element) => getComputedStyle(element).touchAction)).toBe("none");
  });
});
