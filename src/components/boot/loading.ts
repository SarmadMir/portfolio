/**
 * What the boot is actually waiting for. Progress is real: each milestone is a
 * thing that arrived, weighted by how long it usually takes, and the cube's
 * twelve turns are released as their total passes the prototype's thresholds.
 */

export interface Milestones {
  /** document.fonts.ready. */
  fonts: boolean;
  /** The stage's renderer (three and R3F, in its worker) has loaded and has the cube's scene. */
  chunk: boolean;
  /** The stage is drawing the cube: reported as its first frame begins. */
  canvas: boolean;
  /** The cube's face texture is built (it is uploaded with the first frame). */
  texture: boolean;
  /** The field's buffers exist (fieldSignals.ready). */
  field: boolean;
}

export type Milestone = keyof Milestones;

/** Weights in arrival order; they add up to 100. */
export const MILESTONES: Record<Milestone, number> = { fonts: 15, chunk: 25, canvas: 20, texture: 15, field: 25 };

export function loadProgress(done: Milestones): number {
  let total = 0;
  for (const name of Object.keys(MILESTONES) as Milestone[]) if (done[name]) total += MILESTONES[name];
  return total;
}

/** A load this long is given up on: no WebGL or a failed chunk must not hold the page behind the veil. */
export const STALL_LIMIT_MS = 20_000;

export function stalled(elapsedMs: number): boolean {
  return elapsedMs >= STALL_LIMIT_MS;
}
