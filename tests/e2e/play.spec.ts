import { expect, test, type Page } from "@playwright/test";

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
        await expect(slot.getByRole("button", { name: "Play" })).toBeVisible();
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
      await beat.getByRole("button", { name: "Play" }).click();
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
      await beat.getByRole("button", { name: "Play" }).click();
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

    test("chess from the keyboard: arrows move the cursor, Enter picks and places", async ({ page }) => {
      await page.goto("/");
      await bring(page, "chess");
      const beat = page.locator('[data-beat="chess"]');
      const board = beat.getByRole("group", { name: "Chess board" });
      await beat.getByRole("button", { name: "Play" }).click();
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
