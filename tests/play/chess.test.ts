import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { applyMove, piecesOf, focusReducer, indexOfSquare, startPosition, squareName } from "@/components/play/chess/board";
import { chooseMove } from "@/components/play/chess/opponent";

const blackToMove = (fen: string) => new Chess(fen);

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
    expect(chooseMove(game, () => 0)?.san).toBe(legal[0]);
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
