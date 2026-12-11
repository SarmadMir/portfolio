import type { MotionTokens } from "@/lib/motion/motion-tokens";
import type { CubePalette } from "./cube-object";
import { loadProgress, type Milestone, type Milestones } from "./loading";
import { createRig, type MotionMode, type Rig } from "./rig";

/** A fresh random seed for a scramble. Its own function so a render does not call Math.random itself. */
export function newSeed(): number {
  return Math.floor(Math.random() * 2 ** 32);
}

/** One run of the boot: the rig, the colours it was built with and what it has loaded so far. */
export interface BootRun {
  readonly rig: Rig;
  readonly palette: CubePalette;
  readonly motion: MotionMode;
  readonly milestones: Milestones;
  /** Something the boot waits for has arrived: seen on the page, or reported by the stage. */
  mark(milestone: Milestone): void;
  /** Load progress, 0–100, from the milestones. */
  progress(): number;
}

interface RunOptions {
  seed: number;
  motion: MotionMode;
  tokens: MotionTokens;
  aspect: number;
  palette: CubePalette;
}

export function createRun({ seed, motion, tokens, aspect, palette }: RunOptions): BootRun {
  const milestones: Milestones = { fonts: false, chunk: false, canvas: false, texture: false, field: false };
  return {
    rig: createRig({ seed, motion, tokens, aspect }),
    palette,
    motion,
    milestones,
    mark(milestone) {
      milestones[milestone] = true;
    },
    progress: () => loadProgress(milestones),
  };
}
