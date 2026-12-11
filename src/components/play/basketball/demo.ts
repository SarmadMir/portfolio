import { STORY, within } from "../story";
import { FLASH_MS, netSwing, PREVIEW_POINTS, PREVIEW_STEP, type Scene } from "./draw";
import { aimFromKeys, createGame, previewArc, shoot, START, STEP, stepGame } from "./physics";

/**
 * The free throw's title screen, told by the page's scroll: the ball on the
 * line while its aim draws itself, then one shot that drops clean through
 * and rolls back out, then the ball on the line again for the visitor's turn.
 * The shot is the game's own physics, run once and kept, so it rewinds exactly.
 */

/** A clean swish (tests/play/story.test.ts): from the middle of its window, so no rounding puts it on the rim. */
export const DEMO_AIM = { angleDeg: 61, power: 0.92 } as const;

/** The share of the play spent on the flight up to the make; the drop and the bounce take the rest. */
const TO_MAKE = 0.75;

interface Frame {
  x: number;
  y: number;
  spin: number;
}

export interface DemoTrack {
  /** One frame per physics step, from the launch until the ball is still. */
  frames: Frame[];
  /** The frame on which the ball went through the rim. */
  madeAt: number;
}

let cached: DemoTrack | null = null;

export function demoTrack(): DemoTrack {
  if (cached) return cached;
  const game = createGame();
  const aim = aimFromKeys(DEMO_AIM.angleDeg, DEMO_AIM.power);
  shoot(game, aim.vx, aim.vy);
  const frames: Frame[] = [{ x: START.x, y: START.y, spin: 0 }];
  let spin = 0;
  let madeAt = -1;
  // Six seconds is far past any rest; the loop ends when the ball stops.
  for (let step = 0; step < 6 / STEP; step += 1) {
    const events = stepGame(game, STEP);
    // The live game spins the ball the same way while it flies.
    spin += (game.ball.vx / 3) * STEP;
    frames.push({ x: game.ball.x, y: game.ball.y, spin });
    if (events.made && madeAt < 0) madeAt = frames.length - 1;
    if (game.phase !== "flight") break;
  }
  cached = { frames, madeAt };
  return cached;
}

/** The track's frame for a moment of the play: the flight to the make takes most of it, evenly in time. */
function frameAt(t: number, track: DemoTrack): number {
  const last = track.frames.length - 1;
  const made = track.madeAt > 0 ? track.madeAt : last;
  if (t <= TO_MAKE) return Math.round((t / TO_MAKE) * made);
  return Math.round(made + ((t - TO_MAKE) / (1 - TO_MAKE)) * (last - made));
}

export function demoScene(progress: number): Scene {
  const aim = aimFromKeys(DEMO_AIM.angleDeg, DEMO_AIM.power);
  if (progress < STORY.setup) {
    const count = Math.round(PREVIEW_POINTS * within(progress, 0, STORY.setup));
    return { ball: { x: START.x, y: START.y }, spin: 0, preview: count > 0 ? previewArc(START, aim.vx, aim.vy, count, PREVIEW_STEP) : null, flash: 0, swing: 0 };
  }

  const track = demoTrack();
  if (progress < STORY.play) {
    const index = frameAt(within(progress, STORY.setup, STORY.play), track);
    const frame = track.frames[index];
    const since = track.madeAt > 0 && index >= track.madeAt ? ((index - track.madeAt) * STEP * 1000) / FLASH_MS : -1;
    const lit = since >= 0 && since < 1;
    return { ball: { x: frame.x, y: frame.y }, spin: frame.spin, preview: null, flash: lit ? 1 - since : 0, swing: lit ? netSwing(since) : 0 };
  }

  // The ball has rolled back out; as in the game, it is returned to the line for the next shot.
  return { ball: { x: START.x, y: START.y }, spin: 0, preview: null, flash: 0, swing: 0 };
}

/** What the title screen shows: the aim drawing, the shot, or the ball back on the line for the visitor. */
export function demoMoment(progress: number): "aim" | "shot" | "turn" {
  if (progress < STORY.setup) return "aim";
  return progress < STORY.play ? "shot" : "turn";
}
