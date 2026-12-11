import type { RenderMode } from "@/lib/three/frame-driver";
import type { BootFrame, StageFrame, StageState } from "./protocol";

/**
 * What the stage's scenes read. It lives beside the renderer, wherever that
 * runs (a worker, or the page itself where workers cannot hold a canvas).
 * State is for React: a patch makes a new snapshot and wakes subscribers.
 * The frame is for useFrame: it is replaced without waking anyone but the
 * frame driver, which draws once if the stage is otherwise still.
 */

export const RESTING_FRAME: StageFrame = { scroll: 0, travel: 0, reveal: 1, pointerX: -9999, pointerY: -9999, pointerOn: 0 };

/**
 * When the stage draws: not at all while there is nothing on it, every frame
 * while there is, and with reduced motion only when the page says something
 * moved.
 */
export function drawMode(state: StageState): RenderMode {
  const something = (state.field !== null && state.colours !== null) || state.boot !== null;
  if (!something) return "never";
  return state.still ? "demand" : "always";
}

export interface StageInputs {
  state(): StageState;
  frame(): StageFrame;
  /** The boot's cube as the page last sent it, or null when no boot is running. */
  bootFrame(): BootFrame | null;
  patch(patch: Partial<StageState>): void;
  setFrame(frame: StageFrame): void;
  setBootFrame(frame: BootFrame): void;
  subscribe(listener: () => void): () => void;
  onFrame(listener: () => void): () => void;
}

export function createInputs(): StageInputs {
  let state: StageState = { still: false, colours: null, field: null, boot: null };
  let frame = RESTING_FRAME;
  let bootFrame: BootFrame | null = null;
  const stateListeners = new Set<() => void>();
  const frameListeners = new Set<() => void>();

  return {
    state: () => state,
    frame: () => frame,
    bootFrame: () => bootFrame,
    patch(patch) {
      state = { ...state, ...patch };
      if (state.boot === null) bootFrame = null;
      for (const listener of stateListeners) listener();
    },
    setFrame(next) {
      frame = next;
      for (const listener of frameListeners) listener();
    },
    setBootFrame(next) {
      bootFrame = next;
      for (const listener of frameListeners) listener();
    },
    subscribe(listener) {
      stateListeners.add(listener);
      return () => void stateListeners.delete(listener);
    },
    onFrame(listener) {
      frameListeners.add(listener);
      return () => void frameListeners.delete(listener);
    },
  };
}

/** The renderer's own inputs: one per realm. */
export const inputs = createInputs();
