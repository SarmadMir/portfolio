import type { MotionTokens } from "@/lib/motion/motion-tokens";
import { cameraPlan } from "./framing";
import { applyMove, createCube, invert, scramble, solutionFor, type Cubie, type Move } from "./model";
import { poseOf, type Pose } from "./pose";
import {
  fullStages,
  initialSequence,
  isMoving,
  landed,
  reducedStages,
  stepSequence,
  targetTurns,
  type SequenceConfig,
  type SequenceState,
} from "./timeline";

export type MotionMode = "full" | "reduced";

/**
 * Everything the scene and the overlay need to draw one frame of one run. One
 * mutable object per run: the ticker advances it, the scene and the overlay
 * read it. It never goes through React state.
 */
export interface Rig {
  readonly motion: MotionMode;
  readonly tokens: MotionTokens;
  readonly config: SequenceConfig;
  /** The turns that solve the scramble. Empty in reduced motion: the cube starts solved. */
  readonly solution: readonly Move[];
  /** The cube with every finished turn applied. */
  cubies: Cubie[];
  sequence: SequenceState;
  /** The layer in flight and how far it has turned, in radians, eased. */
  turn: { move: Move; angle: number } | null;
  pose: Pose;
}

interface RigOptions {
  seed: number;
  motion: MotionMode;
  tokens: MotionTokens;
  /** The viewport's width over its height: the camera's fit depends on it. */
  aspect: number;
}

function poseFor(rig: Pick<Rig, "sequence" | "config" | "tokens">, aspect: number): Pose {
  return poseOf(rig.sequence, rig.config, rig.tokens, cameraPlan(aspect));
}

export function createRig({ seed, motion, tokens, aspect }: RigOptions): Rig {
  const moves = motion === "full" ? scramble(seed) : [];
  const config: SequenceConfig = {
    total: moves.length,
    turnMs: tokens.baseMs,
    stages: motion === "full" ? fullStages(tokens) : reducedStages(tokens),
  };
  const rig = {
    motion,
    tokens,
    config,
    solution: solutionFor(moves),
    cubies: moves.reduce(applyMove, createCube()),
    sequence: initialSequence,
    turn: null,
  };
  return { ...rig, pose: poseFor(rig, aspect) };
}

/**
 * Moves the rig forward by `dtMs` with the load at `progress` (0–100).
 * Returns whether it is still moving, so the caller knows when frames are needed.
 */
export function advanceRig(rig: Rig, dtMs: number, progress: number, aspect: number): boolean {
  const { config, solution, tokens } = rig;
  const before = rig.sequence;
  const next = stepSequence(before, dtMs, { target: targetTurns(progress, config.total), complete: progress >= 100 }, config);

  if (next !== before) {
    for (let done = before.done; done !== next.done; ) {
      if (next.done > done) {
        rig.cubies = applyMove(rig.cubies, solution[done]);
        done += 1;
      } else {
        rig.cubies = applyMove(rig.cubies, invert(solution[done - 1]));
        done -= 1;
      }
    }
    rig.sequence = next;
    if (next.turn) {
      const move = next.turn.dir === 1 ? solution[next.done] : invert(solution[next.done - 1]);
      rig.turn = { move, angle: move.turns * (Math.PI / 2) * tokens.standard(next.turn.elapsed / config.turnMs) };
    } else {
      rig.turn = null;
    }
  }
  rig.pose = poseFor(rig, aspect);
  return isMoving(next);
}

/** Every skip lands on the end state: solved, inside the face, the light gone. */
export function skipRig(rig: Rig, aspect: number): void {
  rig.cubies = createCube();
  rig.sequence = landed(rig.config);
  rig.turn = null;
  rig.pose = poseFor(rig, aspect);
}
