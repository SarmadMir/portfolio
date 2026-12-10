"use client";

import { Glyph } from "@/components/Glyph";
import { useTheme } from "@/lib/theme/ThemeProvider";

/**
 * The theme switch: a frosted circle at the top right of the page, outside the
 * bar so the bar stays five items. 40px on the wide frame, a 44px target on the
 * small one. Both names and both glyphs are in the markup and CSS shows the
 * pair for the theme on <html>, so the first paint is right before any script runs.
 */
export function ThemeControl() {
  const { toggle } = useTheme();
  return (
    <button
      type="button"
      onClick={toggle}
      className="frost pointer-events-auto absolute top-[calc(env(safe-area-inset-top,0px)+var(--space-3))] right-4 flex size-11 items-center justify-center rounded-pill text-ink-2 transition-colors [--frost-shadow:inset_0_1px_0_0_var(--frost-edge)] hover:text-ink md:top-7 md:right-16 md:size-10"
    >
      <span className="sr-only theme-light:hidden">Switch to light theme</span>
      <span className="sr-only hidden theme-light:block">Switch to dark theme</span>
      <Glyph name="moon" className="block size-5 theme-light:hidden" />
      <Glyph name="sun" className="hidden size-5 theme-light:block" />
    </button>
  );
}
