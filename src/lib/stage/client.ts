import type { StageFrame, StageState, ToStage } from "./protocol";

/**
 * The page's side of the stage. Anything may tell it what to draw at any time;
 * it remembers, and passes it on once the renderer exists. Nothing here
 * imports three: this is all the page pays for until the stage is wanted.
 */

export interface StageStatus {
  /** Something has asked to be drawn, so the renderer should be started. */
  wanted: boolean;
  /** The renderer has drawn its first frame. */
  ready: boolean;
}

type Sink = (message: ToStage) => void;

export interface StageClient {
  /** Tell the stage what has changed. A field (or boot) to draw makes the stage wanted. */
  set(patch: Partial<StageState>): void;
  /** Where the page is right now. Cheap: call it as often as it changes. */
  frame(frame: StageFrame): void;
  /** Start the renderer now, before there is anything to draw (the boot does). */
  want(): void;
  /** For <Stage>: the renderer exists; everything told so far is replayed to it. */
  connect(sink: Sink): void;
  /** For <Stage>: a renderer that has been connected, to send it something outside state and frame. */
  send(message: ToStage): void;
  markReady(): void;
  snapshot(): StageStatus;
  subscribe(listener: () => void): () => void;
}

export function createStageClient(): StageClient {
  let sink: Sink | null = null;
  let told: Partial<StageState> = {};
  let lastFrame: StageFrame | null = null;
  let status: StageStatus = { wanted: false, ready: false };
  const listeners = new Set<() => void>();

  const change = (next: Partial<StageStatus>) => {
    const merged = { ...status, ...next };
    if (merged.wanted === status.wanted && merged.ready === status.ready) return;
    status = merged;
    for (const listener of listeners) listener();
  };

  return {
    set(patch) {
      told = { ...told, ...patch };
      if (patch.field) change({ wanted: true });
      sink?.({ type: "state", patch });
    },
    frame(frame) {
      lastFrame = frame;
      sink?.({ type: "frame", frame });
    },
    want() {
      change({ wanted: true });
    },
    connect(next) {
      sink = next;
      next({ type: "state", patch: told });
      if (lastFrame) next({ type: "frame", frame: lastFrame });
    },
    send(message) {
      sink?.(message);
    },
    markReady() {
      change({ ready: true });
    },
    snapshot: () => status,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

/** The page's one stage. */
export const stage = createStageClient();
