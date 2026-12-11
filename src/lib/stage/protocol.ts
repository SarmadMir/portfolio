import type { FieldData } from "@/components/field/formations";

/**
 * What passes between the page and the stage. The stage is the one WebGL
 * renderer; it runs in a worker where the browser allows, so every message is
 * plain data.
 */

/** The three field tokens as the theme resolves them, "#rrggbb". */
export interface StageColours {
  far: string;
  near: string;
  live: string;
}

/** What changes rarely. React inside the stage re-renders when it does. */
export interface StageState {
  /** Reduced motion: frames only when something changes. */
  still: boolean;
  colours: StageColours | null;
  field: FieldData | null;
}

/** What changes while the page moves. Read on each frame; never re-renders anything. */
export interface StageFrame {
  /** The page's scroll, with Work's held stretch taken out. */
  scroll: number;
  /** How far Work's strip has travelled, in CSS pixels. */
  travel: number;
  /** 0 hides the field, 1 shows it. */
  reveal: number;
  pointerX: number;
  pointerY: number;
  /** 1 while a pointer is on the page, 0 once it has gone. */
  pointerOn: number;
}

export interface StageSize {
  width: number;
  height: number;
  dpr: number;
}

export type ToStage =
  | ({ type: "init"; canvas: OffscreenCanvas | HTMLCanvasElement } & StageSize)
  | ({ type: "resize" } & StageSize)
  | { type: "state"; patch: Partial<StageState> }
  | { type: "frame"; frame: StageFrame };

export type FromStage = { type: "ready" };
