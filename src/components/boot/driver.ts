import { fieldSignals } from "@/components/field/signals";
import { gsap } from "@/lib/motion/gsap";
import type { MotionTokens } from "@/lib/motion/motion-tokens";
import { stage } from "@/lib/stage/client";
import { arrivalItems, arrive, holdItems } from "./arrive";
import { faceRect, type ScreenRect } from "./framing";
import { stalled } from "./loading";
import type { Phase } from "./timeline";
import { advanceRig, skipRig } from "./rig";
import type { BootRun } from "./run";
import { BOOT_ATTRIBUTE, markBootSeen, sessionStore } from "./session";

/** The skip button appears this long after the boot starts. */
const SKIP_AFTER_MS = 800;
/** A frame longer than this counts as this much: a stalled tab does not jump the sequence. */
const MAX_FRAME_MS = 64;
const SCROLL_KEYS = new Set([" ", "ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End"]);

export interface OverlayElements {
  root: HTMLElement;
  loader: HTMLElement;
  track: HTMLElement;
  fill: HTMLElement;
  state: HTMLElement;
  pct: HTMLElement;
  skip: HTMLElement;
  /** The mark that lifts out of the groove and flies to Home. */
  lift: HTMLElement;
}

export interface BootInfo {
  phase: Phase;
  done: number;
  total: number;
  progress: number;
}

export interface DriverOptions {
  run: BootRun;
  tokens: MotionTokens;
  reduced: boolean;
  /** "site" boots the real page; "lab" is the harness: no field, no session flag. */
  variant: "site" | "lab";
  elements: OverlayElements;
  /** The harness drives the load by hand: its value, or null for the real milestones. */
  manual: () => number | null;
  /** Where the mark lands: the Home slot's mark. */
  homeSelector: string;
  /** "landing": the cube is no longer needed. "done": the page is showing. */
  onStage: (stage: "landing" | "done") => void;
  onInfo?: (info: BootInfo) => void;
}

export interface Driver {
  skip(): void;
  dispose(): void;
}

const html = () => document.documentElement;

/** Children of <body> that hold nothing a visitor could reach. */
const NOT_CONTENT = new Set(["SCRIPT", "STYLE", "LINK", "TEMPLATE"]);

/**
 * Takes the page behind the boot out of reach: it is covered, so nothing on it
 * should take focus or be read out. Skip is then the only stop. Returns what
 * gives the page back.
 */
function holdPage(overlay: HTMLElement): () => void {
  const held = [...document.body.children].filter(
    (element): element is HTMLElement => element instanceof HTMLElement && element !== overlay && !element.inert && !NOT_CONTENT.has(element.tagName),
  );
  for (const element of held) element.inert = true;
  return () => {
    for (const element of held) element.inert = false;
  };
}
const aspectOf = () => {
  const { clientWidth, clientHeight } = html();
  return clientHeight > 0 ? clientWidth / clientHeight : 1;
};

/**
 * Runs one boot: advances the rig on the GSAP ticker, sends the stage the cube
 * for each frame, writes the overlay's DOM, flies the mark, and lands. It is the
 * only thing that owns time. Every skip, the stall limit, a renderer that could
 * not start and the sequence's own end go through land().
 */
export function startDriver(options: DriverOptions): Driver {
  const { run, tokens, reduced, variant, elements, manual, homeSelector, onStage, onInfo } = options;
  const { rig } = run;
  const root = html();

  const startedAt = performance.now();
  let landing = false;
  let finished = false;
  let disposed = false;
  let skipArmed = false;
  let faded = false;
  let lift: { from: ScreenRect; to: DOMRect | null } | null = null;
  let last = "";
  let shownPercent = -1;
  let frame = 0;
  let giveBack = 0;
  /** Set once the input listeners are attached (below); land() lets go of them. */
  let detachInput = () => {};

  root.setAttribute(BOOT_ATTRIBUTE, "running");
  if (variant === "site") fieldSignals.reveal = 0;
  // The harness keeps its panel in reach; the site has nothing to reach until it lands.
  const releasePage = variant === "site" ? holdPage(elements.root) : () => {};

  // Real loading. The stage reports its own (chunk, texture, canvas: Boot.tsx passes them to run.mark); the rest is observed here.
  void document.fonts.ready.then(() => run.mark("fonts"));
  if (variant === "lab") run.mark("field");

  /** The cube as it stands, for the stage to draw. */
  const show = () => stage.boot({ cubies: rig.cubies, turn: rig.turn, pose: rig.pose });
  show();

  const skipTimer = window.setTimeout(() => {
    skipArmed = true;
  }, SKIP_AFTER_MS);

  /** `live` is false for the last write on landing: it reports the end state without starting the fade or the flight. */
  function write(live = true): void {
    const { pose, sequence, config } = rig;
    const progress = manual() ?? run.progress();
    const percent = Math.round(Math.min(100, Math.max(0, progress)));

    // The page is touched only when what the loader shows has changed, not on every frame.
    if (percent !== shownPercent) {
      shownPercent = percent;
      elements.fill.style.width = `${percent}%`;
      elements.pct.textContent = `${percent}%`;
      elements.track.setAttribute("aria-valuenow", String(percent));
      elements.state.textContent = percent >= 100 ? "Ready" : "Loading";
    }
    const loaderShown = String(pose.loaderShown);
    if (elements.loader.dataset.shown !== loaderShown) elements.loader.dataset.shown = loaderShown;
    const skipShown = String(skipArmed && pose.loaderShown && !landing);
    if (elements.skip.dataset.shown !== skipShown) elements.skip.dataset.shown = skipShown;

    const key = `${sequence.phase}|${sequence.done}|${percent}`;
    if (key !== last) {
      last = key;
      elements.root.dataset.phase = sequence.phase;
      elements.root.dataset.done = String(sequence.done);
      onInfo?.({ phase: sequence.phase, done: sequence.done, total: config.total, progress: percent });
    }

    if (!live) return;
    if (reduced) {
      if (!faded && pose.phase !== "solving") {
        faded = true;
        root.setAttribute(BOOT_ATTRIBUTE, "fading");
      }
      return;
    }
    writeLift();
  }

  /** The mark leaves the groove in ink and flies to the Home slot as the camera passes into the face. */
  function writeLift(): void {
    const { pose } = rig;
    if (pose.phase !== "pass" && pose.phase !== "landed") return;
    if (!lift) {
      const width = root.clientWidth;
      const height = root.clientHeight;
      const from = faceRect(aspectOf(), rig.pose.camZ, width, height);
      lift = { from, to: document.querySelector(homeSelector)?.getBoundingClientRect() ?? null };
      elements.lift.style.width = `${from.w}px`;
      elements.lift.style.height = `${from.h}px`;
      elements.lift.style.display = "block";
    }
    const { from, to } = lift;
    const k = pose.enter;
    const x = to ? from.x + (to.left - from.x) * k : from.x;
    const y = to ? from.y + (to.top - from.y) * k : from.y;
    const scale = to ? 1 + (to.width / from.w - 1) * k : 1;
    elements.lift.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
  }

  function tick(_time: number, deltaTime: number): void {
    if (landing || disposed) return;
    if (fieldSignals.ready) run.mark("field");
    const manualProgress = manual();
    // The renderer could not start (no WebGL): there is no cube to wait for. Or the load has taken too long.
    if (stage.snapshot().failed || (manualProgress === null && stalled(performance.now() - startedAt))) {
      skip();
      return;
    }
    advanceRig(rig, Math.min(deltaTime, MAX_FRAME_MS), manualProgress ?? run.progress(), aspectOf());
    show();
    write();
    if (rig.sequence.phase === "landed") land();
  }

  function land(): void {
    if (landing || disposed) return;
    landing = true;
    gsap.ticker.remove(tick);
    detachInput();
    // The cube's last frame is the end state (the ground and nothing else), whether it was reached or skipped to.
    show();
    write(false);
    if (variant === "site") fieldSignals.reveal = 1;
    // The cube goes first: the canvas shows only the field over the veil (the same ground), then the veil goes.
    onStage("landing");
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(finish);
    });
  }

  function finish(): void {
    if (disposed || finished) return;
    finished = true;
    const items = arrivalItems();
    if (!reduced) holdItems(items);
    if (variant === "site") {
      root.setAttribute(BOOT_ATTRIBUTE, "done");
      markBootSeen(sessionStore());
    } else {
      root.removeAttribute(BOOT_ATTRIBUTE);
    }
    elements.lift.style.display = "none";
    onStage("done");
    // The arrival outlives the driver: it is a short tween on the page's own items and clears itself.
    arrive(items, tokens, reduced);
    // Releasing inert restyles the whole page, so it gets a task of its own rather than lengthening the frame
    // that lands (the arrival's reads above would otherwise force that restyle inside it).
    giveBack = window.setTimeout(releasePage, 0);
  }

  function skip(): void {
    if (landing || disposed) return;
    skipRig(rig, aspectOf());
    lift = null;
    elements.lift.style.display = "none";
    land();
  }

  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") skip();
    else if (SCROLL_KEYS.has(event.key) && event.target === document.body) event.preventDefault();
  };
  const hold = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  window.addEventListener("keydown", onKey);
  elements.root.addEventListener("wheel", hold, { passive: false });
  elements.root.addEventListener("touchmove", hold, { passive: false });
  /** Nothing is left to skip or hold once the run has ended, so the listeners go then, not when the component does. */
  const detach = () => {
    window.removeEventListener("keydown", onKey);
    elements.root.removeEventListener("wheel", hold);
    elements.root.removeEventListener("touchmove", hold);
  };
  detachInput = detach;
  gsap.ticker.add(tick);

  return {
    skip,
    dispose() {
      if (disposed) return;
      disposed = true;
      gsap.ticker.remove(tick);
      window.clearTimeout(skipTimer);
      window.clearTimeout(giveBack);
      cancelAnimationFrame(frame);
      detach();
      // Landed, but the page had not been given back yet.
      if (finished) releasePage();
      if (!finished) {
        // Cut short (the route was hidden or left): leave the page as it would be landed.
        releasePage();
        if (variant === "site") {
          fieldSignals.reveal = 1;
          if (landing) {
            root.setAttribute(BOOT_ATTRIBUTE, "done");
            markBootSeen(sessionStore());
          } else {
            root.removeAttribute(BOOT_ATTRIBUTE);
          }
        } else {
          root.removeAttribute(BOOT_ATTRIBUTE);
        }
      }
    },
  };
}
