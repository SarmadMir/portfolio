/**
 * The boot sequence as a pure state machine, advanced by elapsed time:
 *
 *   solving  turns play one at a time towards the target the load progress sets
 *   stages   in order, each for a fixed time: hold, bend, settle, square, pass
 *            (reduced motion has one: fade)
 *   landed   the page takes over
 *
 * Time left over when a turn or a stage ends carries into the next, so n turns
 * take exactly n turn durations at any frame rate. A stalled load
 * stalls the cube: with no target above `done` nothing moves.
 */

export type StageName = "hold" | "bend" | "settle" | "square" | "pass" | "fade";
export type Phase = "solving" | StageName | "landed";

export interface Stage {
  name: StageName;
  ms: number;
}

export interface SequenceConfig {
  /** Turns in the solution. Zero when the cube starts solved (reduced motion). */
  total: number;
  turnMs: number;
  stages: readonly Stage[];
}

export interface SequenceState {
  phase: Phase;
  /** Turns of the solution already applied. */
  done: number;
  /** The turn in flight: +1 plays solution[done], -1 undoes solution[done - 1]. */
  turn: { dir: 1 | -1; elapsed: number } | null;
  /** Milliseconds into the current stage. */
  elapsed: number;
}

export interface SequenceInput {
  /** How many turns the progress value asks for. */
  target: number;
  /** The progress value has reached 100. */
  complete: boolean;
}

export const initialSequence: SequenceState = { phase: "solving", done: 0, turn: null, elapsed: 0 };

/** The durations the sequence needs, as the motion tokens give them. */
export interface StageTimes {
  baseMs: number;
  slowMs: number;
  bootMs: number;
}

/**
 * Full motion, after the last turn: hold (duration-base), the bend (duration-slow),
 * hold (duration-base), the cube squares to the camera and the camera closes on
 * the face (duration-boot), the pass into the face (duration-boot). Both holds
 * are duration-base so the boot lands under 4 s on a fast network (brief §9).
 */
export function fullStages({ baseMs, slowMs, bootMs }: StageTimes): Stage[] {
  return [
    { name: "hold", ms: baseMs },
    { name: "bend", ms: slowMs },
    { name: "settle", ms: baseMs },
    { name: "square", ms: bootMs },
    { name: "pass", ms: bootMs },
  ];
}

/** Reduced motion: the one cross-fade, duration-slow. */
export function reducedStages({ slowMs }: StageTimes): Stage[] {
  return [{ name: "fade", ms: slowMs }];
}

/** 0–100 onto 0–total turns. Turn k is released when the value reaches k/total of 100; the last needs 100. */
export function targetTurns(progress: number, total: number): number {
  const clamped = Math.min(100, Math.max(0, progress));
  return Math.min(total, Math.floor((clamped / 100) * total + 1e-6));
}

const stageIndex = (phase: Phase, config: SequenceConfig) => config.stages.findIndex((stage) => stage.name === phase);

export function stepSequence(state: SequenceState, dtMs: number, input: SequenceInput, config: SequenceConfig): SequenceState {
  let { phase, done, turn, elapsed } = state;
  let dt = dtMs;

  while (dt > 0 && phase !== "landed") {
    if (phase === "solving") {
      if (turn) {
        const used = Math.min(dt, config.turnMs - turn.elapsed);
        dt -= used;
        if (turn.elapsed + used >= config.turnMs) {
          done += turn.dir;
          turn = null;
        } else {
          turn = { dir: turn.dir, elapsed: turn.elapsed + used };
        }
      } else if (input.target > done) {
        turn = { dir: 1, elapsed: 0 };
      } else if (input.target < done) {
        turn = { dir: -1, elapsed: 0 };
      } else if (input.complete && done === config.total) {
        phase = config.stages[0]?.name ?? "landed";
        elapsed = 0;
      } else {
        break; // waiting for the value to rise
      }
      continue;
    }

    const index = stageIndex(phase, config);
    const length = config.stages[index].ms;
    const used = Math.min(dt, length - elapsed);
    dt -= used;
    elapsed += used;
    if (elapsed >= length) {
      phase = config.stages[index + 1]?.name ?? "landed";
      elapsed = 0;
    }
  }

  if (phase === state.phase && done === state.done && turn === state.turn && elapsed === state.elapsed) return state;
  return { phase, done, turn, elapsed };
}

/** Jumps to the end: every skip lands here. */
export function landed(config: SequenceConfig): SequenceState {
  return { phase: "landed", done: config.total, turn: null, elapsed: 0 };
}

/** Whether frames are needed: something is moving. */
export function isMoving(state: SequenceState): boolean {
  return state.turn !== null || (state.phase !== "solving" && state.phase !== "landed");
}
