"use client";

import { flushSync } from "react-dom";
import { Glyph } from "@/components/Glyph";
import { prefersReducedMotion } from "@/lib/motion/useReducedMotion";
import { useTheme } from "@/lib/theme/ThemeProvider";

/**
 * The theme switch: a frosted circle at the top right of the screen, outside the
 * bar so the bar stays five items, and there at any depth of the page. 40px on
 * the wide frame, a 44px target on the small one, where it leaves and returns
 * with the bottom bar (Taskbar.tsx). Both names and both glyphs are in the markup
 * and CSS shows the pair for the theme on <html>, so the first paint is right
 * before any script runs.
 */
export function ThemeControl() {
  const { toggle } = useTheme();

  // A cross-fade of the whole page where the browser can snapshot it; the
  // switch is instant where it cannot, and under reduced motion.
  const switchTheme = () => {
    const root = document.documentElement;
    if (!document.startViewTransition || prefersReducedMotion()) {
      toggle();
      return;
    }
    root.dataset.transition = "theme";
    const transition = document.startViewTransition(() => flushSync(toggle));
    const done = () => delete root.dataset.transition;
    transition.finished.then(done, done);
  };

  return (
    <button
      type="button"
      onClick={switchTheme}
      data-theme-control
      className="frost pointer-events-auto fixed top-[calc(env(safe-area-inset-top,0px)+var(--space-3))] right-4 flex size-11 items-center justify-center rounded-pill text-ink-2 transition-colors [--frost-shadow:inset_0_1px_0_0_var(--frost-edge)] hover:text-ink md:top-7 md:right-16 md:size-10"
    >
      <span className="sr-only theme-light:hidden">Switch to light theme</span>
      <span className="sr-only hidden theme-light:block">Switch to dark theme</span>
      <Glyph name="moon" className="block size-5 theme-light:hidden" />
      <Glyph name="sun" className="hidden size-5 theme-light:block" />
    </button>
  );
}
