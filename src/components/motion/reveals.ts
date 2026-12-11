import { motion } from "@/lib/motion/tokens";
import { REVEAL_MARGIN, hasReached, kerningMargins, lettersOf, riseMs, staggerDelay, wasThere, type Letter } from "./reveal-state";

const TARGETS = "[data-reveal], [data-reveal-stagger], [data-section-title], [data-signature]";
/** Set on <html> while arrivals are on: styles/reveals.css holds back whatever is not marked yet. */
const ON = "data-reveals";
/** Set on a thing once it has arrived: empty for an arrival (which the stylesheet plays), THERE for what was on screen already. */
const DONE = "data-revealed";
const THERE = "there";
const DELAY = "--reveal-delay";
/** A title's letter while it rises, the box that clips it, and how long it waits (styles/reveals.css). */
const LETTER = "data-letter";
const MASK = "data-letter-mask";
const LETTER_DELAY = "--letter-delay";
/** If the last letter never reports that it landed, the title is put back this long after it should have. */
const GRACE_MS = 400;

/**
 * Things arriving as the page reaches them, once each. Windows open, text and
 * controls rise 16px, the signature is written, titles rise letter by letter
 * out of a mask.
 *
 * One IntersectionObserver watches all of them, and the stylesheet does the
 * moving (styles/reveals.css): a thing is held back until it is marked, then
 * plays its arrival once. Nothing is measured or styled from here, so setting this up costs
 * the page next to nothing however many things there are. Only a title needs
 * script: it is split into its letters as it arrives and put back whole once
 * the last one has landed.
 *
 * Only opacity hides anything, so everything stays reachable by keyboard and
 * by a reader before it has arrived. Returns what puts the page back.
 */
export function reveals(): () => void {
  const root = document.documentElement;
  const targets = [...document.querySelectorAll(TARGETS)];
  const looked = new WeakSet<Element>();
  /** Titles whose letters are rising: each entry puts its title back as it was. */
  const rising = new Set<() => void>();

  /**
   * Letters rise out of their masks, 30ms apart; then the title is plain text
   * again. While it is split a reader still gets it whole, from its label.
   */
  const raise = (title: HTMLElement) => {
    const text = title.textContent ?? "";
    const letters = lettersOf(text);
    const whole = [...title.childNodes];
    const set = startsOf(title, letters);
    const row = document.createElement("span");
    row.setAttribute("aria-hidden", "true");
    let last: HTMLElement | null = null;
    for (const { letter, delay } of letters) {
      const mask = document.createElement("span");
      mask.setAttribute(MASK, "");
      last = document.createElement("span");
      last.setAttribute(LETTER, "");
      last.style.setProperty(LETTER_DELAY, delay);
      last.textContent = letter;
      mask.append(last);
      row.append(mask);
    }

    const settle = () => {
      window.clearTimeout(timer);
      rising.delete(settle);
      title.removeAttribute("aria-label");
      title.replaceChildren(...whole);
    };
    const timer = window.setTimeout(settle, riseMs(letters.length, motion().slow * 1000) + GRACE_MS);
    last?.addEventListener("animationend", settle, { once: true });
    rising.add(settle);

    title.setAttribute("aria-label", text);
    title.replaceChildren(row);
    if (set) {
      // Apart, the letters lose their kerning. They get it back, so nothing shifts when the title is whole again.
      const masks = [...row.children] as HTMLElement[];
      const margins = kerningMargins(set, masks.map((mask) => mask.getBoundingClientRect().left));
      margins.forEach((margin, index) => margin !== 0 && masks[index].style.setProperty("margin-left", `${margin}px`));
    }
    title.setAttribute(DONE, "");
  };

  const arrive = (element: Element, instantly: boolean) => {
    observer.unobserve(element);
    if (element.matches("[data-reveal-stagger]")) {
      Array.from(element.children).forEach((child, index) => (child as HTMLElement).style.setProperty(DELAY, staggerDelay(index)));
    }
    // A title that is not drawn (Work's, on the strip) or was already on screen has nothing to raise.
    if (!instantly && element.matches("[data-section-title]") && (element as HTMLElement).offsetWidth > 1) {
      raise(element as HTMLElement);
      return;
    }
    element.setAttribute(DONE, instantly ? THERE : "");
  };

  const observer = new IntersectionObserver(
    (entries) => {
      const height = window.innerHeight;
      for (const entry of entries) {
        const first = !looked.has(entry.target);
        looked.add(entry.target);
        const top = entry.boundingClientRect.top;
        if (first ? wasThere(top, height) : entry.isIntersecting || hasReached(top, height)) arrive(entry.target, first);
      }
      // Only now is anything held back: what was on screen at the first look has been marked.
      root.setAttribute(ON, "");
    },
    { rootMargin: REVEAL_MARGIN },
  );
  for (const target of targets) observer.observe(target);

  return () => {
    observer.disconnect();
    root.removeAttribute(ON);
    for (const settle of [...rising]) settle();
    for (const target of targets) {
      target.removeAttribute(DONE);
      if (target.matches("[data-reveal-stagger]")) for (const child of Array.from(target.children)) (child as HTMLElement).style.removeProperty(DELAY);
    }
  };
}

/**
 * Where each letter starts in the title as it is set, kerning included. Null
 * when that cannot be read simply: the title is more than one run of text, or
 * more than one line.
 */
function startsOf(title: HTMLElement, letters: Letter[]): number[] | null {
  const text = title.firstChild;
  if (title.childNodes.length !== 1 || !(text instanceof Text)) return null;
  const range = document.createRange();
  range.selectNodeContents(text);
  if (range.getClientRects().length !== 1) return null;
  let offset = 0;
  return letters.map(({ letter }) => {
    range.setStart(text, offset);
    range.setEnd(text, (offset += letter.length));
    return range.getBoundingClientRect().left;
  });
}
