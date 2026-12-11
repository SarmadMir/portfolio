/**
 * The Work strip's travel as arithmetic: progress is 0 with the first window
 * in focus and 1 with the last. Pure, so the choreography only wires it up.
 */

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** The window nearest the strip's position. */
export function windowAt(progress: number, count: number): number {
  if (count <= 1) return 0;
  return Math.round(clamp01(progress) * (count - 1));
}

/** 1 on the window in focus, 0 a whole window away, linear between. */
export function focusOf(progress: number, index: number, count: number): number {
  if (count <= 1) return 1;
  return 1 - Math.min(1, Math.abs(clamp01(progress) * (count - 1) - index));
}

/** The scroll position that puts a window in focus, given the pinned stretch. */
export function scrollForWindow(start: number, end: number, index: number, count: number): number {
  if (count <= 1) return start;
  return start + ((end - start) * index) / (count - 1);
}

/** "01 / 02", as the windows' title bars write it. */
export function counter(index: number, count: number): string {
  const two = (value: number) => String(value).padStart(2, "0");
  return `${two(index + 1)} / ${two(count)}`;
}
