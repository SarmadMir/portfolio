import { describe, expect, it } from "vitest";
import {
  BALL_R,
  BOARD,
  GRAVITY,
  MAX_SPEED,
  RIM,
  START,
  STEP,
  advance,
  aimFromDrag,
  aimFromKeys,
  aimText,
  createGame,
  positionAt,
  previewArc,
  shoot,
  stepGame,
  type Game,
  type StepEvents,
} from "@/components/play/basketball/physics";

/** Steps a game until `stop` says so (or a time cap), collecting how often each event fired. */
function run(game: Game, seconds: number, stop?: (g: Game) => boolean) {
  const totals = { made: 0, rested: 0, returned: 0 };
  for (let i = 0; i < seconds / STEP; i++) {
    const ev: StepEvents = stepGame(game, STEP);
    if (ev.made) totals.made += 1;
    if (ev.rested) totals.rested += 1;
    if (ev.returned) totals.returned += 1;
    if (stop?.(game)) break;
  }
  return totals;
}

/** A ball released in mid air, skipping the launch. */
function airborne(x: number, y: number, vx: number, vy: number): Game {
  const game = createGame();
  game.ball = { x, y, vx, vy };
  game.phase = "flight";
  return game;
}

describe("launch", () => {
  it("follows the parabola for a known aim", () => {
    const aim = aimFromKeys(45, 0.6);
    const game = createGame();
    expect(shoot(game, aim.vx, aim.vy)).toBe(true);
    const t = 0.7;
    for (let i = 0; i < Math.round(t / STEP); i++) stepGame(game, STEP);
    const expected = positionAt(START, aim.vx, aim.vy, t);
    expect(game.ball.x).toBeCloseTo(expected.x, 1);
    expect(game.ball.y).toBeCloseTo(expected.y, 1);
    expect(expected.y).toBeCloseTo(START.y + aim.vy * t - 0.5 * GRAVITY * t * t, 6);
  });

  it("ignores a second shot while the ball is in flight", () => {
    const game = createGame();
    expect(shoot(game, 40, 40)).toBe(true);
    expect(shoot(game, 10, 10)).toBe(false);
  });
});

describe("aimFromDrag", () => {
  it("launches opposite the drag", () => {
    const aim = aimFromDrag(-10, -10);
    expect(aim.vx).toBeGreaterThan(0);
    expect(aim.vy).toBeGreaterThan(0);
  });

  it("clamps power however far the pointer goes", () => {
    const aim = aimFromDrag(-500, -500);
    expect(aim.speed).toBeCloseTo(MAX_SPEED, 6);
    expect(aim.power).toBe(1);
    expect(Math.hypot(aim.vx, aim.vy)).toBeCloseTo(MAX_SPEED, 6);
  });

  it("gives no power for no drag", () => {
    expect(aimFromDrag(0, 0).speed).toBe(0);
  });
});

describe("previewArc", () => {
  it("starts at the ball and follows the same parabola", () => {
    const aim = aimFromKeys(50, 0.8);
    const dt = 0.07;
    const points = previewArc(START, aim.vx, aim.vy, 12, dt);
    expect(points[0]).toEqual({ x: START.x, y: START.y });
    points.forEach((p, i) => {
      const want = positionAt(START, aim.vx, aim.vy, i * dt);
      expect(p.x).toBeCloseTo(want.x, 6);
      expect(p.y).toBeCloseTo(want.y, 6);
    });
  });
});

describe("rim and board", () => {
  it("scores exactly once for a ball dropped between the tips", () => {
    const x = (RIM.frontX + RIM.backX) / 2 - 1;
    const game = airborne(x, RIM.y + 12, 0, 0);
    const totals = run(game, 3);
    expect(totals.made).toBe(1);
  });

  it("does not score a ball that falls outside the rim", () => {
    const game = airborne(RIM.frontX - 12, RIM.y + 12, 0, 0);
    expect(run(game, 3).made).toBe(0);
  });

  it("reflects off the backboard and loses energy", () => {
    const vx = 40;
    const game = airborne(BOARD.x - BALL_R - 2, BOARD.y1 - 4, vx, 0);
    const before = vx * vx;
    run(game, 1, (g) => g.ball.vx < 0);
    expect(game.ball.vx).toBeLessThan(0);
    expect(game.ball.vx * game.ball.vx).toBeLessThan(before);
    expect(Math.abs(game.ball.vx)).toBeCloseTo(vx * BOARD.restitution, 0);
  });

  it("bounces off a rim tip", () => {
    // Falls straight onto the front tip, slightly outside the opening.
    const game = airborne(RIM.frontX - 1, RIM.y + 10, 0, 0);
    run(game, 1, (g) => g.ball.vy > 0);
    expect(game.ball.vy).toBeGreaterThan(0);
  });
});

describe("backboard from behind", () => {
  it("is solid from the back: the keyboard shot that clears the top and returns off the wall does not score", () => {
    // Default angle 50, ArrowUp three times (0.88 to 1.00), then Space.
    const aim = aimFromKeys(50, 0.88 + 3 * 0.04);
    const game = createGame();
    shoot(game, aim.vx, aim.vy);
    let made = 0;
    let crossedBack = false;
    for (let i = 0; i < 12 / STEP; i++) {
      const before = game.ball.x;
      if (stepGame(game, STEP).made) made += 1;
      if (before - BALL_R >= BOARD.x && game.ball.x - BALL_R < BOARD.x && game.ball.y > BOARD.y0 && game.ball.y < BOARD.y1) crossedBack = true;
      if (game.phase !== "flight") break;
    }
    expect(crossedBack).toBe(false);
    expect(made).toBe(0);
  });

  it("bounces a ball that arrives from behind, moving left, back the way it came", () => {
    const game = airborne(BOARD.x + BALL_R + 1, (BOARD.y0 + BOARD.y1) / 2, -40, 0);
    run(game, 1, (g) => g.ball.vx > 0);
    expect(game.ball.vx).toBeGreaterThan(0);
    expect(game.ball.x - BALL_R).toBeGreaterThanOrEqual(BOARD.x - 1e-9);
  });
});

describe("floor", () => {
  it("comes to rest, reports it once, then returns to the start", () => {
    const game = airborne(60, 30, 20, 0);
    const totals = run(game, 8);
    expect(totals.rested).toBe(1);
    expect(totals.returned).toBe(1);
    expect(game.phase).toBe("ready");
    expect(game.ball.x).toBe(START.x);
    expect(game.ball.y).toBe(START.y);
  });

  it("is resting with zero velocity before the return", () => {
    const game = airborne(60, 30, 20, 0);
    run(game, 8, (g) => g.phase === "resting");
    expect(game.phase).toBe("resting");
    expect(game.ball.vx).toBe(0);
    expect(game.ball.vy).toBe(0);
    expect(game.ball.y).toBeCloseTo(BALL_R, 6);
  });
});

describe("advance", () => {
  it("runs fixed steps from a variable frame time", () => {
    const a = airborne(40, 40, 10, 0);
    const b = airborne(40, 40, 10, 0);
    advance(a, 0.05);
    for (let i = 0; i < 6; i++) stepGame(b, STEP);
    expect(a.ball.x).toBeCloseTo(b.ball.x, 6);
    expect(a.ball.y).toBeCloseTo(b.ball.y, 6);
  });
});

describe("aimText", () => {
  it("says the angle in degrees and the power in percent, rounded", () => {
    expect(aimText(52, 0.88)).toBe("Angle 52 degrees, power 88 percent");
    expect(aimText(50.4, 0.876)).toBe("Angle 50 degrees, power 88 percent");
    expect(aimText(5, 0.2)).toBe("Angle 5 degrees, power 20 percent");
    expect(aimText(85, 1)).toBe("Angle 85 degrees, power 100 percent");
  });
});
