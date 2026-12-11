import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { DEMO_AIM, demoScene, demoTrack } from "@/components/play/basketball/demo";
import { aimFromKeys, createGame, START, stepGame, STEP } from "@/components/play/basketball/physics";
import { DEMO_OPENING, demoIndex, demoPositions } from "@/components/play/chess/demo";
import { STORY, storyStep } from "@/components/play/story";

describe("a beat's story", () => {
  it("is three steps: the setup, the play, then the visitor's turn", () => {
    expect(storyStep(0)).toBe(0);
    expect(storyStep(STORY.setup - 0.001)).toBe(0);
    expect(storyStep(STORY.setup)).toBe(1);
    expect(storyStep(STORY.play - 0.001)).toBe(1);
    expect(storyStep(STORY.play)).toBe(2);
    expect(storyStep(1)).toBe(2);
  });
});

describe("the free throw's demo shot", () => {
  it("is a clean swish: nothing touches the ball before it drops through", () => {
    const track = demoTrack();
    expect(track.madeAt).toBeGreaterThan(0);
    // Replay it and check that only gravity acted until the make.
    const game = createGame();
    const aim = aimFromKeys(DEMO_AIM.angleDeg, DEMO_AIM.power);
    game.ball.vx = aim.vx;
    game.ball.vy = aim.vy;
    game.phase = "flight";
    for (let i = 0; i < track.madeAt; i += 1) {
      const vx = game.ball.vx;
      stepGame(game, STEP);
      expect(game.ball.vx).toBe(vx);
    }
  });

  it("sets up with the ball on the line while its aim draws itself", () => {
    expect(demoScene(0).ball).toMatchObject({ x: START.x, y: START.y });
    expect(demoScene(0).preview?.length ?? 0).toBe(0);
    const half = demoScene(STORY.setup / 2).preview?.length ?? 0;
    const whole = demoScene(STORY.setup - 0.001).preview?.length ?? 0;
    expect(half).toBeGreaterThan(0);
    expect(whole).toBeGreaterThan(half);
  });

  it("flies during the play, and the net answers the make", () => {
    const mid = demoScene((STORY.setup + STORY.play) / 2);
    expect(mid.preview).toBeNull();
    expect(mid.ball.y).toBeGreaterThan(START.y + 10);
    const flashes = Array.from({ length: 200 }, (_, i) => demoScene(STORY.setup + ((STORY.play - STORY.setup) * i) / 199).flash);
    expect(Math.max(...flashes)).toBeGreaterThan(0.5);
  });

  it("rolls back out after the make, and the visitor's turn starts with the ball back on the line", () => {
    const track = demoTrack();
    const after = track.frames[track.frames.length - 1];
    expect(after.x).toBeLessThan(track.frames[track.madeAt].x);
    for (const progress of [STORY.play, 1]) {
      const end = demoScene(progress);
      expect(end).toEqual({ ball: { x: START.x, y: START.y }, spin: 0, preview: null, flash: 0, swing: 0 });
    }
  });

  it("is the same scene for the same progress: scrolling back rewinds it", () => {
    expect(demoScene(0.5)).toEqual(demoScene(0.5));
  });
});

describe("the chess board's demo opening", () => {
  it("is the Italian Game, played legally", () => {
    const rules = new Chess();
    for (const san of DEMO_OPENING) rules.move(san);
    expect(rules.fen()).toBe("r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4");
    expect(demoPositions().at(-1)?.fen).toBe(rules.fen());
  });

  it("keeps each piece's identity, so a moved piece travels", () => {
    const end = demoPositions().at(-1)!;
    const at = (id: string) => end.pieces.find((piece) => piece.id === id)?.square;
    expect(at("wp-e2")).toBe("e4");
    expect(at("wn-g1")).toBe("f3");
    expect(at("wb-f1")).toBe("c4");
    expect(at("bb-f8")).toBe("c5");
  });

  it("holds the start through the setup, plays a move at a time, and rests on the last", () => {
    expect(demoIndex(0)).toBe(0);
    expect(demoIndex(STORY.setup - 0.001)).toBe(0);
    expect(demoIndex(STORY.play)).toBe(DEMO_OPENING.length);
    expect(demoIndex(1)).toBe(DEMO_OPENING.length);
    let last = 0;
    const seen = new Set<number>();
    for (let i = 0; i <= 400; i += 1) {
      const index = demoIndex(i / 400);
      expect(index).toBeGreaterThanOrEqual(last);
      last = index;
      seen.add(index);
    }
    expect(seen.size).toBe(DEMO_OPENING.length + 1);
  });
});
