import { expect, test as base, type BrowserContext } from "@playwright/test";

export type { Locator, Page } from "@playwright/test";

/**
 * `test` and `expect` for every spec that is not about the boot: an automatic
 * fixture marks the session as having seen the boot (sessionStorage, before
 * any script runs), so `/` loads straight to the page instead of sitting
 * through the cube. tests/e2e/boot.spec.ts imports from @playwright/test
 * instead and sees a first visit.
 */
export const test = base.extend<{ seenBoot: void }>({
  seenBoot: [
    async ({ context }, use) => {
      await pastBoot(context);
      await use();
    },
    { auto: true },
  ],
});

/** The same for a context a test makes itself (browser.newContext), which the fixture cannot reach. */
export async function pastBoot(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    try {
      window.sessionStorage.setItem("boot", "seen");
    } catch {
      // Storage is blocked: the boot plays, as it would for the visitor.
    }
  });
}

export { expect };
