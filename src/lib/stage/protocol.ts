import type { CubePalette } from "@/components/boot/cube-object";
import type { Milestone } from "@/components/boot/loading";
import type { Rig } from "@/components/boot/rig";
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
  /** The boot's cube is on the stage, in these colours. Null once it has landed. */
  boot: { palette: CubePalette } | null;
}

/**
 * The boot's cube for one frame: the parts of the rig it is drawn from. The
 * page owns the rig and its time (it also moves the loader and the mark with
 * it); the stage only draws what it is sent.
 */
export type BootFrame = Pick<Rig, "cubies" | "turn" | "pose">;

/** What the stage reports back while a boot runs: its chunk has loaded and holds the cube's scene, the face is built, the cube's first frame is being drawn. */
export type BootReport = Extract<Milestone, "chunk" | "texture" | "canvas">;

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
  | { type: "frame"; frame: StageFrame }
  | { type: "boot"; frame: BootFrame };

/**
 * ready: the first frame with the field in it is drawn. boot: a report while a
 * boot runs. failed: the renderer could not start (no WebGL where it runs).
 */
export type FromStage = { type: "ready" } | { type: "boot"; milestone: BootReport } | { type: "failed" };
