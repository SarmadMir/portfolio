import type { StageFrame, StageState } from "./protocol";

/**
 * What the stage's scenes read. It lives beside the renderer, wherever that
 * runs (a worker, or the page itself where workers cannot hold a canvas).
 * State is for React: a patch makes a new snapshot and wakes subscribers.
 * The frame is for useFrame: it is replaced without waking anyone but the
 * frame driver, which draws once if the stage is otherwise still.
 */

export const RESTING_FRAME: StageFrame = { scroll: 0, travel: 0, reveal: 1, pointerX: -9999, pointerY: -9999, pointerOn: 0 };

export interface StageInputs {
  state(): StageState;
  frame(): StageFrame;
  patch(patch: Partial<StageState>): void;
  setFrame(frame: StageFrame): void;
  subscribe(listener: () => void): () => void;
  onFrame(listener: () => void): () => void;
}

export function createInputs(): StageInputs {
  let state: StageState = { still: false, colours: null, field: null };
  let frame = RESTING_FRAME;
  const stateListeners = new Set<() => void>();
  const frameListeners = new Set<() => void>();

  return {
    state: () => state,
    frame: () => frame,
    patch(patch) {
      state = { ...state, ...patch };
      for (const listener of stateListeners) listener();
    },
    setFrame(next) {
      frame = next;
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
