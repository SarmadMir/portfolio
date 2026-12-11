import { MARK_APEX_M, MARK_APEX_S } from "@/lib/mark";
import type { Ease } from "@/lib/motion/motion-tokens";
import { START_ROT, type CameraPlan } from "./framing";
import type { Phase, SequenceConfig, SequenceState } from "./timeline";

export type Easings = { standard: Ease; spring: Ease };

/** Everything the scene and the overlay need for one frame, apart from the turn in flight. */
export interface Pose {
  phase: Phase;
  /** The mark's chevron: 50 is the S, 70 the M. */
  apex: number;
  /** The carved mark is on the cube's face (it lifts off for the pass). */
  markOnFace: boolean;
  /** The cube group's rotation. */
  rotX: number;
  rotY: number;
  /** The camera's distance on z. */
  camZ: number;
  /** The pass into the face, eased 0–1: the seams, the light and the stone follow it. */
  enter: number;
  /** Reduced motion's cross-fade, eased 0–1. */
  fade: number;
  /** The loader (bar and label) is showing: it goes as the cube squares up. */
  loaderShown: boolean;
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const LOADING: readonly Phase[] = ["solving", "hold", "bend", "settle"];

/** The sequence's state as what is drawn: the prototype's tweens, as a function of the stage and the time in it. */
export function poseOf(state: SequenceState, config: SequenceConfig, ease: Easings, plan: CameraPlan): Pose {
  const { phase, elapsed } = state;
  const stage = config.stages.find((s) => s.name === phase);
  const t = phase === "landed" ? 1 : stage ? Math.min(1, elapsed / stage.ms) : 0;
  const reduced = config.stages[0]?.name === "fade";

  const pose: Pose = {
    phase,
    apex: reduced ? MARK_APEX_M : MARK_APEX_S,
    markOnFace: true,
    rotX: START_ROT.x,
    rotY: START_ROT.y,
    camZ: plan.start,
    enter: 0,
    fade: 0,
    loaderShown: LOADING.includes(phase) || phase === "fade",
  };
  if (reduced) {
    pose.fade = phase === "landed" ? 1 : phase === "fade" ? ease.standard(t) : 0;
    return pose;
  }

  switch (phase) {
    case "bend":
      pose.apex = mix(MARK_APEX_S, MARK_APEX_M, ease.spring(t));
      break;
    case "settle":
      pose.apex = MARK_APEX_M;
      break;
    case "square": {
      const k = ease.standard(t);
      pose.apex = MARK_APEX_M;
      pose.rotX = START_ROT.x * (1 - k);
      pose.rotY = START_ROT.y * (1 - k);
      pose.camZ = mix(plan.start, plan.squared, k);
      break;
    }
    case "pass":
    case "landed": {
      const k = ease.standard(t);
      pose.apex = MARK_APEX_M;
      pose.markOnFace = false;
      pose.rotX = 0;
      pose.rotY = 0;
      pose.camZ = mix(plan.squared, plan.entered, k);
      pose.enter = k;
      break;
    }
  }
  return pose;
}
