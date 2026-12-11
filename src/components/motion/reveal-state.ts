/**
 * When a thing arrives, as plain rules. A thing has reached the page once its
 * top edge is inside the top 88% of the viewport: just inside the bottom edge.
 */
export const REVEAL_LINE = 0.88;

/** The same line as an IntersectionObserver margin: the bottom 12% of the viewport does not count yet. */
export const REVEAL_MARGIN = `0px 0px -${Math.round((1 - REVEAL_LINE) * 100)}% 0px`;

/** Between the members of a group. */
const STAGGER_MS = 80;

export function hasReached(top: number, viewportHeight: number): boolean {
  return top < viewportHeight * REVEAL_LINE;
}

/**
 * On the first look: what is on screen at all, or above it, was there before
 * the choreography was. It is left as it is, so nothing in view blinks out.
 */
export function wasThere(top: number, viewportHeight: number): boolean {
  return top < viewportHeight;
}

/** How long member `index` of a group waits before it follows the one before. */
export function staggerDelay(index: number): string {
  return `${index * STAGGER_MS}ms`;
}

/** Between the letters of a title. */
const LETTER_MS = 30;

export interface Letter {
  letter: string;
  /** How long this letter waits before it rises. */
  delay: string;
}

/**
 * A title as the letters that rise one after another. A space becomes a
 * no-break space: each letter is laid out as its own box, where a plain space
 * would collapse to nothing.
 */
export function lettersOf(text: string): Letter[] {
  return graphemes(text).map((letter, index) => ({ letter: /^\s$/.test(letter) ? "\u00a0" : letter, delay: `${index * LETTER_MS}ms` }));
}

/** From the first letter leaving to the last one landing, given duration-slow in ms. */
export function riseMs(count: number, slowMs: number): number {
  return Math.max(0, count - 1) * LETTER_MS + slowMs;
}

/** Under this, a difference between two measured positions is noise, in px. */
const NOISE_PX = 0.05;

/**
 * Letters set as separate boxes lose the kerning between them, so the title
 * would jump when it is put back whole. Given where each letter starts in the
 * whole title and where it starts apart, this is the margin to put before each
 * letter so that apart matches whole.
 */
export function kerningMargins(whole: number[], apart: number[]): number[] {
  let given = 0;
  return apart.map((left, index) => {
    const off = Math.round((whole[index] - whole[0] - (left - apart[0]) - given) * 100) / 100;
    if (Math.abs(off) < NOISE_PX) return 0;
    given += off;
    return off;
  });
}

/** Characters as a reader counts them: an emoji or an accented letter is one. */
function graphemes(text: string): string[] {
  if (typeof Intl.Segmenter !== "function") return Array.from(text);
  return Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text), (part) => part.segment);
}
