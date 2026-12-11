import { expect, test } from "./fixtures";

/**
 * The 404 page: rendered inside the root layout only (no taskbar, no field),
 * so it has to read well alone, in both themes, on a phone and on a desktop.
 */

for (const theme of ["dark", "light"] as const) {
  for (const viewport of [
    { width: 375, height: 812 },
    { width: 1440, height: 900 },
  ]) {
    test(`404 (${theme}, ${viewport.width}px): status, the way home, no console errors, nothing overflows`, async ({
      page,
    }) => {
      const problems: string[] = [];
      // The browser itself logs "Failed to load resource" for the document it was told is a 404: that one is the point.
      page.on("console", (message) => {
        if (message.type() === "error" && !message.location().url.endsWith("/there-is-nothing-here")) problems.push(message.text());
      });
      page.on("pageerror", (error) => problems.push(error.message));
      await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
      await page.setViewportSize(viewport);

      const response = await page.goto("/there-is-nothing-here");
      expect(response?.status()).toBe(404);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(page).toHaveTitle("Page not found · Sarmad Mir");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

      const home = page.getByRole("link", { name: "Back to sarmadmir.dev" });
      await expect(home).toBeVisible();
      await expect(home).toHaveAttribute("href", "/");
      await expect(home).toHaveClass(/btn-primary/);
      // The mark is there, inline, and the page needs no scrolling.
      await expect(page.locator("main svg")).toHaveCount(1);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      // Ink on ground: the text is not the ground's own colour.
      const colours = await page.evaluate(() => ({
        ground: getComputedStyle(document.body).backgroundColor,
        ink: getComputedStyle(document.querySelector("h1")!).color,
      }));
      expect(colours.ink).not.toBe(colours.ground);

      await home.click();
      await expect(page).toHaveURL("/");
      expect(problems).toEqual([]);
    });
  }
}
