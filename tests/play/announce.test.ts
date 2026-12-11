import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { describeMove } from "@/components/play/chess/announce";

const play = (fen: string, from: string, to: string) => new Chess(fen).move({ from, to, promotion: "q" });

describe("describeMove", () => {
  it("says a quiet move in words", () => {
    const move = play("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1", "g8", "f6");
    expect(describeMove(move)).toBe("Black played knight to f6.");
  });

  it("names the piece taken", () => {
    const move = play("4k3/8/8/3p4/4P3/8/8/4K3 b - - 0 1", "d5", "e4");
    expect(describeMove(move)).toBe("Black played pawn takes pawn on e4.");
  });

  it("says castling and promotion", () => {
    expect(describeMove(play("4k2r/8/8/8/8/8/8/4K3 b k - 0 1", "e8", "g8"))).toBe("Black castled kingside.");
    expect(describeMove(play("4k3/8/8/8/8/8/6p1/4K3 b - - 0 1", "g2", "g1"))).toBe("Black played pawn to g1, promoting to queen.");
  });
});
