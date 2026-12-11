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

    test("chess: a pawn moves, Black answers, Reset puts the pieces back", async ({ page }) => {
      await page.goto("/");
      await bring(page, "chess");
      const beat = page.locator('[data-beat="chess"]');
      const board = beat.getByRole("group", { name: "Chess board" });
      await expect(beat.getByText("Press Play to start")).toBeVisible();
      await beat.getByRole("button", { name: "Play chess" }).click();
      await expect(beat.getByText("Your move")).toBeVisible();

      await board.getByRole("button", { name: "e2, white pawn" }).click();
      await expect(board.getByRole("button", { name: "e4, empty, legal move" })).toBeVisible();
      await board.getByRole("button", { name: "e4, empty, legal move" }).click();
      await expect(board.getByRole("button", { name: /^e4, white pawn/ })).toBeVisible();

      // Black replies: sixteen black pieces, and no longer all on their first squares.
      await expect(beat.getByText("Your move")).toBeVisible({ timeout: 10_000 });
      const home = await board.getByRole("button", { name: /^[a-h][78], black / }).count();
      expect(home).toBe(15);

      await beat.getByRole("button", { name: "Reset" }).click();
      await expect(board.getByRole("button", { name: "e2, white pawn" })).toBeVisible();
      await expect(board.getByRole("button", { name: /^[a-h][78], black / })).toHaveCount(16);
    });

    test("tabbing from the top reaches Play basketball, then Play chess, with no scroll first, and the chunk waits for focus", async ({ page }) => {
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
        if (names.length === 0) {
          // Nothing of either game has been fetched while Tab is still on its way.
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
      await expect(live).toHaveText(/^Black played (pawn|knight|bishop|queen|rook|king) (to|takes \w+ on) [a-h][1-8]\. Your move\.$/, { timeout: 10_000 });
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
