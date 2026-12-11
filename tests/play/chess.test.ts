import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { applyMove, piecesOf, focusReducer, indexOfSquare, startPosition, squareName } from "@/components/play/chess/board";
import { chooseMove } from "@/components/play/chess/opponent";

const blackToMove = (fen: string) => new Chess(fen);

/** mulberry32: a small seeded random source, so a test can fix the opponent's choices. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("squares", () => {
  it("names the corners with white at the bottom", () => {
    expect(squareName(0)).toBe("a8");
    expect(squareName(7)).toBe("h8");
    expect(squareName(56)).toBe("a1");
    expect(squareName(63)).toBe("h1");
  });

  it("round-trips all 64 squares", () => {
    const names = new Set<string>();
    for (let index = 0; index < 64; index += 1) {
      const name = squareName(index);
      names.add(name);
      expect(indexOfSquare(name)).toBe(index);
    }
    expect(names.size).toBe(64);
  });
});

describe("focusReducer", () => {
  it("moves one square per arrow", () => {
    expect(focusReducer(27, "ArrowUp")).toBe(19);
    expect(focusReducer(27, "ArrowDown")).toBe(35);
    expect(focusReducer(27, "ArrowLeft")).toBe(26);
    expect(focusReducer(27, "ArrowRight")).toBe(28);
  });

  it("clamps at all four edges", () => {
    expect(focusReducer(3, "ArrowUp")).toBe(3);
    expect(focusReducer(59, "ArrowDown")).toBe(59);
    expect(focusReducer(24, "ArrowLeft")).toBe(24);
    expect(focusReducer(31, "ArrowRight")).toBe(31);
  });

  it("ignores other keys", () => {
    expect(focusReducer(10, "a")).toBe(10);
  });
});

describe("chooseMove", () => {
  it("plays a mate in one when it exists", () => {
    // Fool's mate: after 1.f3 e5 2.g4, Black plays Qh4#.
    const game = blackToMove("rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2");
    const move = chooseMove(game, () => 0);
    expect(move?.san).toBe("Qh4#");
  });

  it("takes the most valuable capture when there is no mate", () => {
    // The black knight on d4 can take a pawn on e2, a rook on b3 or a queen on f3.
    const game = blackToMove("4k3/8/8/8/3n4/1R3Q2/4P3/4K3 b - - 0 1");
    const move = chooseMove(game, () => 0);
    expect(move?.captured).toBe("q");
    expect(move?.to).toBe("f3");
  });

  it("returns a legal move, deterministic for a given random source", () => {
    const game = blackToMove("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1");
    const legal = game.moves();
    const first = chooseMove(game, () => 0.5);
    const again = chooseMove(game, () => 0.5);
    expect(first).not.toBeNull();
    expect(legal).toContain(first?.san);
    expect(again?.san).toBe(first?.san);
  });

  it("does not move a piece to a square where it is taken for less", () => {
    // Qxd4 would win a pawn and lose the queen to the e3 pawn.
    const game = blackToMove("3qk3/8/8/8/3P4/4P3/8/4K3 b - - 0 1");
    for (const seed of [0, 0.25, 0.5, 0.75, 0.99]) {
      expect(chooseMove(game, () => seed)?.san).not.toBe("Qxd4+");
      expect(chooseMove(game, () => seed)?.san).not.toBe("Qxd4");
    }
  });

  it("still takes a defended pawn with a pawn (an even trade of pawns is not a loss)", () => {
    const game = blackToMove("4k3/8/8/3p4/4P3/8/8/4K3 b - - 0 1");
    expect(chooseMove(game, () => 0)?.san).toBe("dxe4");
  });

  it("develops pieces and takes the centre early instead of pushing a rook pawn", () => {
    const game = blackToMove("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1");
    for (let i = 0; i < 40; i++) {
      const move = chooseMove(game, seeded(i + 1))!;
      expect(["a", "h"]).not.toContain(move.from[0]);
      expect(["p", "n", "b"]).toContain(move.piece);
    }
  });

  it("is deterministic under a seed and varies between seeds", () => {
    const game = blackToMove("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1");
    const run = (seed: number) => chooseMove(game, seeded(seed))?.san;
    expect(run(7)).toBe(run(7));
    const distinct = new Set(Array.from({ length: 40 }, (_, i) => run(i + 1)));
    expect(distinct.size).toBeGreaterThan(1);
  });

  it("answers well inside a frame's budget", () => {
    const positions = [
      "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1",
      "r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2QK2R b KQ - 0 8",
      "r2q1rk1/pp1bbppp/2n1pn2/2pp2B1/3P4/2PBPN2/PPQN1PPP/R3K2R b KQ - 0 9",
    ];
    const start = performance.now();
    const rounds = 10;
    for (let i = 0; i < rounds; i++) for (const fen of positions) chooseMove(new Chess(fen), seeded(i));
    const each = (performance.now() - start) / (rounds * positions.length);
    // One frame is 16 ms; the bound is generous so a slow CI runner does not flake.
    expect(each).toBeLessThan(50);
  });

  it("returns null when there is no move", () => {
    const mated = new Chess("rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3");
    expect(chooseMove(mated, () => 0)).toBeNull();
  });

  it("queens a promotion", () => {
    const game = blackToMove("k7/8/8/8/8/8/6p1/4K2R b - - 0 1");
    const move = chooseMove(game, () => 0);
    expect(move?.promotion).toBe("q");
    expect(move?.to).toBe("h1");
  });
});

describe("applyMove", () => {
  const play = (fen: string, from: string, to: string) => {
    const start = { fen, pieces: piecesOf(fen), last: null };
    const move = new Chess(fen).move({ from, to, promotion: "q" });
    return applyMove(start, move);
  };
  it("starts with 32 pieces and a last move of none", () => {
    const start = startPosition();
    expect(start.pieces).toHaveLength(32);
    expect(start.last).toBeNull();
  });

  it("keeps a piece's identity while it travels and drops a captured one", () => {
    const next = play("4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1", "e4", "d5");
    expect(next.pieces).toHaveLength(3);
    expect(next.pieces.find((piece) => piece.id === "wp-e4")?.square).toBe("d5");
    expect(next.last).toEqual({ from: "e4", to: "d5" });
  });

  it("moves the rook when castling", () => {
    const next = play("4k3/8/8/8/8/8/8/4K2R w K - 0 1", "e1", "g1");
    expect(next.pieces.find((piece) => piece.id === "wr-h1")?.square).toBe("f1");
  });

  it("removes the pawn taken en passant", () => {
    const next = play("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1", "e5", "d6");
    expect(next.pieces.some((piece) => piece.square === "d5")).toBe(false);
  });

  it("queens a promotion", () => {
    const next = play("8/P7/8/8/8/8/8/k6K w - - 0 1", "a7", "a8");
    expect(next.pieces.find((piece) => piece.id === "wp-a7")?.type).toBe("q");
  });
});
