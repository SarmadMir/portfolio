/**
 * The taskbar's decisions, free of React and the DOM: which section the
 * visitor is in, whether the bar is the pill, where the lens sits and what the
 * pill's docked title reads.
 */
import { NAV, type NavId } from "@/config/site";

export interface SectionTop {
  id: Exclude<NavId, "home">;
  /** Top edge relative to the viewport. */
  top: number;
}

/** The section whose top has most recently passed the probe line; home before the first. */
export function currentSection(sections: readonly SectionTop[], probe: number): NavId {
  let current: NavId = "home";
  for (const section of sections) {
    if (section.top <= probe) current = section.id;
  }
  return current;
}

/** Past the hero the bar becomes the pill. Never under 768px: there the bar stays a bar. */
export function isPastHero({ heroBottom, barBottom, wide }: { heroBottom: number; barBottom: number; wide: boolean }): boolean {
  return wide && heroBottom <= barBottom;
}

/** The lens follows the pointer, then keyboard focus, then the section in view. */
export function lensTarget({ current, hovered, focused }: { current: NavId; hovered: NavId | null; focused: NavId | null }): NavId {
  return hovered ?? focused ?? current;
}

/** What the pill reads: the section's name; in Work, the window in focus under it. */
export function dockFor(current: NavId, workWindow: string | null): { eyebrow: string | null; title: string } {
  if (current === "home") return { eyebrow: null, title: "" };
  const label = NAV.find((item) => item.id === current)?.label ?? "";
  if (current === "work" && workWindow) return { eyebrow: label, title: workWindow };
  return { eyebrow: null, title: label };
}
