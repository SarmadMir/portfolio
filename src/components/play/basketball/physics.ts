/**
 * The free throw, with no DOM. World units: x runs 0 to WORLD_W to the right, y runs up from
 * the floor (y = 0). Time is in seconds. The view maps this to pixels (see draw.ts).
 */

export const WORLD_W = 160;
export const GRAVITY = 50;
export const BALL_R = 4;
export const START = { x: 16, y: BALL_R } as const;

/** Fixed timestep: the result of a shot does not depend on the frame rate. */
export const STEP = 1 / 120;

export const MAX_SPEED = 100;
export const MIN_SPEED = 14;
/** Launch speed per world unit of drag. */
export const DRAG_GAIN = 3.2;
export const MIN_ANGLE = (5 * Math.PI) / 180;
export const MAX_ANGLE = (85 * Math.PI) / 180;

export const BOARD = { x: 150, y0: 26, y1: 48, restitution: 0.6 } as const;
/** The rim is the segment between the two tips; the tips are small circles that deflect the ball. */
export const RIM = { y: 32, frontX: 134, backX: 149.2, tipR: 0.9, restitution: 0.6 } as const;

const FLOOR_RESTITUTION = 0.55;
const FLOOR_BOUNCE_FRICTION = 0.9;
/** Below this impact speed a floor contact is a roll, not a bounce. */
const ROLL_BELOW = 10;
const ROLL_FRICTION = 40;
const STOP_BELOW = 1.5;
/** Seconds the resting ball stays put before it goes back to the start. */
export const RETURN_AFTER = 0.6;
/** A shot that has not settled by now is stopped; nothing should fly this long. */
const MAX_FLIGHT = 12;
const MAX_FRAME = 0.1;

export interface Point {
  x: number;
  y: number;
}
export interface Ball extends Point {
  vx: number;
  vy: number;
}
export interface Aim {
  vx: number;
  vy: number;
  speed: number;
  /** 0 to 1 of MAX_SPEED. */
  power: number;
  /** Radians above the horizontal. */
  angle: number;
}
export type Phase = "ready" | "flight" | "resting";
export interface Game {
  ball: Ball;
  phase: Phase;
  /** Set once the shot has gone through the rim, so a bounce back through cannot score twice. */
  scored: boolean;
  restFor: number;
  flightTime: number;
  acc: number;
}
export interface StepEvents {
  made: boolean;
  /** The ball just stopped on the floor. */
  rested: boolean;
  /** The ball just went back to the start. */
  returned: boolean;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function launch(angle: number, speed: number): Aim {
  const s = clamp(speed, 0, MAX_SPEED);
  return { vx: Math.cos(angle) * s, vy: Math.sin(angle) * s, speed: s, power: s / MAX_SPEED, angle };
}

/**
 * The slingshot: (dx, dy) is the pointer minus the ball, in world units with y up. The ball goes
 * the opposite way, so dragging back and down aims forward and up. The angle and power are clamped.
 */
export function aimFromDrag(dx: number, dy: number): Aim {
  const speed = Math.hypot(dx, dy) * DRAG_GAIN;
  if (speed === 0) return launch(MIN_ANGLE, 0);
  return launch(clamp(Math.atan2(-dy, -dx), MIN_ANGLE, MAX_ANGLE), speed);
}

/** The keyboard path: an angle in degrees and a power from 0 to 1. */
export function aimFromKeys(angleDeg: number, power: number): Aim {
  const angle = clamp((angleDeg * Math.PI) / 180, MIN_ANGLE, MAX_ANGLE);
  return launch(angle, clamp(power, 0, 1) * MAX_SPEED);
}

/** The aim as a screen reader says it: whole degrees, whole percent. */
export function aimText(angleDeg: number, power: number): string {
  return `Angle ${Math.round(angleDeg)} degrees, power ${Math.round(power * 100)} percent`;
}

/** Closed form of the flight, before any collision. */
export function positionAt(from: Point, vx: number, vy: number, t: number): Point {
  return { x: from.x + vx * t, y: from.y + vy * t - 0.5 * GRAVITY * t * t };
}

/** The first part of the arc for the dotted preview. Index 0 is the ball itself. */
export function previewArc(from: Point, vx: number, vy: number, count: number, dt: number): Point[] {
  return Array.from({ length: count }, (_, i) => positionAt(from, vx, vy, i * dt));
}

export function createGame(): Game {
  return { ball: { x: START.x, y: START.y, vx: 0, vy: 0 }, phase: "ready", scored: false, restFor: 0, flightTime: 0, acc: 0 };
}

export function resetGame(game: Game): void {
  game.ball = { x: START.x, y: START.y, vx: 0, vy: 0 };
  game.phase = "ready";
  game.scored = false;
  game.restFor = 0;
  game.flightTime = 0;
  game.acc = 0;
}

/** Launches the ball. Only from rest at the start; returns whether it went. */
export function shoot(game: Game, vx: number, vy: number): boolean {
  if (game.phase !== "ready") return false;
  game.ball.vx = vx;
  game.ball.vy = vy;
  game.phase = "flight";
  game.scored = false;
  game.flightTime = 0;
  return true;
}

/** Pushes the ball out of a small fixed circle and reflects the part of its velocity along the normal. */
function bounceOffCircle(ball: Ball, cx: number, cy: number, radius: number, restitution: number): void {
  const nx = ball.x - cx;
  const ny = ball.y - cy;
  const dist = Math.hypot(nx, ny);
  const reach = BALL_R + radius;
  if (dist >= reach || dist === 0) return;
  const ux = nx / dist;
  const uy = ny / dist;
  ball.x = cx + ux * reach;
  ball.y = cy + uy * reach;
  const vn = ball.vx * ux + ball.vy * uy;
  if (vn < 0) {
    ball.vx -= (1 + restitution) * vn * ux;
    ball.vy -= (1 + restitution) * vn * uy;
  }
}

const NONE: StepEvents = { made: false, rested: false, returned: false };

/** One fixed step. */
export function stepGame(game: Game, dt: number): StepEvents {
  if (game.phase === "ready") return NONE;
  if (game.phase === "resting") {
    game.restFor += dt;
    if (game.restFor < RETURN_AFTER) return NONE;
    resetGame(game);
    return { made: false, rested: false, returned: true };
  }

  const ball = game.ball;
  const prevY = ball.y;
  const prevX = ball.x;
  game.flightTime += dt;
  // Exact for constant gravity, so the path matches positionAt at any step size.
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt - 0.5 * GRAVITY * dt * dt;
  ball.vy -= GRAVITY * dt;

  // Made: the centre crosses the rim line going down, between the tips.
  let made = false;
  if (!game.scored && prevY > RIM.y && ball.y <= RIM.y) {
    const cross = prevX + ((ball.x - prevX) * (prevY - RIM.y)) / (prevY - ball.y);
    if (cross > RIM.frontX && cross < RIM.backX) {
      game.scored = true;
      made = true;
    }
  }

  // The board is solid on both faces. From the front the ball is moving right and its right edge
  // reaches the board; from behind it was wholly past the board last step and now its left edge is not.
  if (ball.y > BOARD.y0 && ball.y < BOARD.y1) {
    if (ball.vx > 0 && ball.x + BALL_R > BOARD.x && prevX - BALL_R < BOARD.x) {
      ball.x = BOARD.x - BALL_R;
      ball.vx = -ball.vx * BOARD.restitution;
    } else if (ball.vx < 0 && ball.x - BALL_R < BOARD.x && prevX + BALL_R > BOARD.x) {
      ball.x = BOARD.x + BALL_R;
      ball.vx = -ball.vx * BOARD.restitution;
    }
  }
  bounceOffCircle(ball, RIM.frontX, RIM.y, RIM.tipR, RIM.restitution);
  bounceOffCircle(ball, RIM.backX, RIM.y, RIM.tipR, RIM.restitution);
  if (ball.x - BALL_R < 0 && ball.vx < 0) {
    ball.x = BALL_R;
    ball.vx = -ball.vx * 0.5;
  } else if (ball.x + BALL_R > WORLD_W && ball.vx > 0) {
    ball.x = WORLD_W - BALL_R;
    ball.vx = -ball.vx * 0.5;
  }

  let rested = false;
  if (ball.y <= BALL_R) {
    ball.y = BALL_R;
    if (ball.vy < 0) {
      const impact = -ball.vy;
      if (impact < ROLL_BELOW) {
        ball.vy = 0;
      } else {
        ball.vy = impact * FLOOR_RESTITUTION;
        ball.vx *= FLOOR_BOUNCE_FRICTION;
      }
    }
    if (ball.vy === 0) {
      const slowed = Math.max(0, Math.abs(ball.vx) - ROLL_FRICTION * dt);
      ball.vx = Math.sign(ball.vx) * slowed;
      rested = Math.abs(ball.vx) < STOP_BELOW;
    }
  }
  if (!rested && game.flightTime > MAX_FLIGHT) {
    ball.y = BALL_R;
    rested = true;
  }
  if (rested) {
    ball.vx = 0;
    ball.vy = 0;
    game.phase = "resting";
    game.restFor = 0;
  }
  return { made, rested, returned: false };
}

/** Runs as many fixed steps as the frame time holds and merges what happened in them. */
export function advance(game: Game, frameDt: number): StepEvents {
  game.acc += Math.min(frameDt, MAX_FRAME);
  const total: StepEvents = { made: false, rested: false, returned: false };
  while (game.acc >= STEP) {
    game.acc -= STEP;
    const ev = stepGame(game, STEP);
    total.made ||= ev.made;
    total.rested ||= ev.rested;
    total.returned ||= ev.returned;
  }
  return total;
}
