import { fieldSignals, relayoutField } from "@/components/field/signals";
import { gsap } from "@/lib/motion/gsap";
import { counter, focusOf, scrollForWindow, windowAt } from "./travel-state";
import { WORK_WINDOW_EVENT } from "./work-window";

/** A window that is not in focus stands at the design's 70%: a scrim of ground at the other 30% lies over it. */
const SCRIM = 0.3;
/** Progress at which the strip counts as at its end (scrub makes 1 exact only on arrival). */
const END = 0.995;

/**
 * Work, wide frame: the stage holds still (position: sticky, with the travel
 * reserved under it by styles/work.css) and the page's scroll becomes the
 * strip's travel. The window in focus is full strength and the others dim, the
 * hairline fills, the counter follows, and the field trucks sideways with it.
 * Nothing here changes the page's height. Returns what puts the static strip back.
 */
export function workTravel(scrollTo: (top: number) => void): () => void {
  const section = document.getElementById("work");
  const stage = section?.querySelector<HTMLElement>("[data-work-stage]");
  const track = stage?.querySelector<HTMLElement>("[data-work-track]");
  if (!section || !stage || !track) return () => {};

  const windows = gsap.utils.toArray<HTMLElement>("[data-window]", track);
  const slots = windows.map((element) => element.parentElement ?? element);
  const bar = stage.querySelector<HTMLElement>("[data-work-bar]");
  const count = stage.querySelector<HTMLElement>("[data-work-count]");
  const total = windows.length;
  const restingCount = count?.textContent ?? "";

  // The strip no longer scrolls on its own, and what runs past the page's edge is cut there.
  track.scrollLeft = 0;
  gsap.set(track, { overflowX: "visible" });
  gsap.set(section, { overflowX: "clip" });
  // The strip travels until the last window's right edge reaches the content's right edge.
  // Measured from layout, not from boxes: a window may be mid-arrival, and scaled.
  const distance = () => {
    const first = slots[0];
    const last = slots[total - 1];
    if (!first || !last) return 0;
    const style = getComputedStyle(track);
    const room = track.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
    return Math.max(0, Math.round(last.offsetLeft + last.offsetWidth - first.offsetLeft - room));
  };

  /** The travel as last measured. Taken when the layout changes (here, and at every refresh), never while the strip moves. */
  let length = 0;
  let current = -1;
  const draw = (progress: number) => {
    fieldSignals.travel = progress * length;
    slots.forEach((slot, index) => {
      slot.style.setProperty("--dim", (SCRIM * (1 - focusOf(progress, index, total))).toFixed(3));
    });
    if (bar) bar.style.scale = `${progress} 1`;
    // Once the strip has reached its end the hint has nothing left to say; work.css fades it.
    if (progress >= END) stage.dataset.travelEnd = "";
    else delete stage.dataset.travelEnd;
    const index = windowAt(progress, total);
    if (index === current) return;
    current = index;
    if (count) count.textContent = counter(index, total);
    // The taskbar's docked title reads this.
    section.dataset.current = windows[index]?.dataset.window ?? "";
    window.dispatchEvent(new Event(WORK_WINDOW_EVENT));
  };

  // A browser that does not apply the stylesheet's reservation gets the same thing here:
  // the stage sticky, and a spacer after it as tall as the travel.
  const reserved = getComputedStyle(stage).position === "sticky";
  const spacer = reserved ? null : document.createElement("div");
  if (spacer) {
    spacer.setAttribute("aria-hidden", "true");
    stage.after(spacer);
    gsap.set(stage, { position: "sticky", top: Number.parseFloat(getComputedStyle(section).paddingTop) });
  }
  const measure = () => {
    length = distance();
    if (spacer) spacer.style.height = `${length}px`;
    // The stylesheet works the travel out from viewport units, which run a scrollbar's width short where
    // a scrollbar takes room. The measured figure replaces it (the same number wherever scrollbars overlay).
    else section.style.setProperty("--work-travel", `${length}px`);
  };
  measure();

  const tween = gsap.to(track, {
    x: () => -length,
    ease: "none",
    scrollTrigger: {
      trigger: section,
      start: "top top",
      end: () => `+=${length}`,
      scrub: true,
      invalidateOnRefresh: true,
      onUpdate: (self) => draw(self.progress),
      onRefreshInit: measure,
      onRefresh: (self) => {
        fieldSignals.pin = { start: self.start, length: self.end - self.start };
        relayoutField();
        draw(self.progress);
      },
    },
  });

  // Focus in a window off to the side brings the strip to it: when it lands there, and when it
  // was there already as the travel began (a visitor can tab into Work before this has run).
  const bringTo = (focused: Element | null) => {
    const trigger = tween.scrollTrigger;
    if (!trigger || !focused) return;
    const index = windows.findIndex((element) => element.contains(focused));
    if (index < 0 || index === windowAt(trigger.progress, total)) return;
    scrollTo(scrollForWindow(trigger.start, trigger.end, index, total));
  };
  const onFocus = (event: FocusEvent) => bringTo(event.target as Element | null);
  track.addEventListener("focusin", onFocus);
  bringTo(document.activeElement);

  return () => {
    track.removeEventListener("focusin", onFocus);
    spacer?.remove();
    section.style.removeProperty("--work-travel");
    for (const slot of slots) slot.style.removeProperty("--dim");
    if (bar) bar.style.scale = "";
    if (count) count.textContent = restingCount;
    delete section.dataset.current;
    window.dispatchEvent(new Event(WORK_WINDOW_EVENT));
    delete stage.dataset.travelEnd;
    fieldSignals.travel = 0;
    fieldSignals.pin = undefined;
    relayoutField();
  };
}
