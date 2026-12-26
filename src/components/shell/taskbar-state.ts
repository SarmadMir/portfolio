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

/** Scrolled less than this from the top or bottom of the page, the small bar is always shown. */
const EDGE_ZONE = 16;
/** Moves smaller than this are jitter, not a direction. */
const DIRECTION_SLACK = 2;

/**
 * The bottom bar under 768px: hidden while the page moves down, back as soon
 * as it moves up; never hidden at either end of the page or while focus is in it.
 */
export function smallBarShown({
  shown,
  y,
  lastY,
  max,
  focusInside,
}: {
  shown: boolean;
  y: number;
  lastY: number;
  max: number;
  focusInside: boolean;
}): boolean {
  if (focusInside || y <= EDGE_ZONE || y >= max - EDGE_ZONE) return true;
  const moved = y - lastY;
  if (moved > DIRECTION_SLACK) return false;
  if (moved < -DIRECTION_SLACK) return true;
  return shown;
}

/**
 * The theme control under 768px goes and comes back with the bar, except at the
 * bottom of the page, where the contact buttons and the form sit under its
 * corner. Focus in it still brings it back.
 */
export function smallControlShown(input: Parameters<typeof smallBarShown>[0]): boolean {
  const { y, max, focusInside } = input;
  if (!focusInside && y > EDGE_ZONE && y >= max - EDGE_ZONE) return false;
  return smallBarShown(input);
}

/** Which of `count` bar items an arrow, Home or End key sends focus to; null for any other key or when focus is not on an item. */
export function keyTarget(key: string, index: number, count: number): number | null {
  if (index < 0 || count <= 0) return null;
  if (key === "ArrowRight") return (index + 1) % count;
  if (key === "ArrowLeft") return (index - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}
