import { Chess, type Color, type Move, type PieceSymbol, type Square } from "chess.js";

/*
 * Pure board helpers. Grid indices run in reading order with white at the
 * bottom: 0 is a8, 7 is h8, 56 is a1, 63 is h1.
 */

export const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;
export const SIZE = 8;

export function squareName(index: number): Square {
  const file = FILES[index % SIZE];
  const rank = SIZE - Math.floor(index / SIZE);
  return `${file}${rank}` as Square;
}

export function indexOfSquare(name: string): number {
  const file = FILES.indexOf(name[0] as (typeof FILES)[number]);
  const rank = Number(name[1]);
  return (SIZE - rank) * SIZE + file;
}

/** One arrow key moves focus one square; the edges hold. Other keys change nothing. */
export function focusReducer(index: number, key: string): number {
  const row = Math.floor(index / SIZE);
  const col = index % SIZE;
  switch (key) {
    case "ArrowUp":
      return row > 0 ? index - SIZE : index;
    case "ArrowDown":
      return row < SIZE - 1 ? index + SIZE : index;
    case "ArrowLeft":
      return col > 0 ? index - 1 : index;
    case "ArrowRight":
      return col < SIZE - 1 ? index + 1 : index;
    default:
      return index;
  }
}

/* Pieces carry an id so a moved piece is the same element and can travel. */

export interface PiecePlace {
  id: string;
  type: PieceSymbol;
  color: Color;
  square: string;
}

export interface Position {
  fen: string;
  pieces: PiecePlace[];
  last: { from: string; to: string } | null;
}

export function piecesOf(fen: string): PiecePlace[] {
  return new Chess(fen)
    .board()
    .flat()
    .flatMap((cell) => (cell ? [{ id: `${cell.color}${cell.type}-${cell.square}`, ...cell }] : []));
}

export function startPosition(): Position {
  const fen = new Chess().fen();
  return { fen, pieces: piecesOf(fen), last: null };
}

/** The position after a move chess.js has already accepted: capture, en passant, castling, promotion. */
export function applyMove(position: Position, move: Move): Position {
  const captured = move.flags.includes("e") ? `${move.to[0]}${move.from[1]}` : move.to;
  const rank = move.from[1];
  const rook = move.flags.includes("k") ? ["h", "f"] : move.flags.includes("q") ? ["a", "d"] : null;
  const pieces = position.pieces
    .filter((piece) => piece.square !== captured)
    .map((piece) => {
      if (piece.square === move.from) return { ...piece, square: move.to, type: move.promotion ?? piece.type };
      if (rook && piece.square === `${rook[0]}${rank}`) return { ...piece, square: `${rook[1]}${rank}` };
      return piece;
    });
  return { fen: move.after, pieces, last: { from: move.from, to: move.to } };
}
