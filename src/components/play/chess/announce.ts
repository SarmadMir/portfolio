import type { Move } from "chess.js";

const NAMES = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" } as const;

/** A move in plain words for a live region: a screen reader reads "Nf6" as letters. */
export function describeMove(move: Move): string {
  const who = move.color === "w" ? "White" : "Black";
  if (move.flags.includes("k")) return `${who} castled kingside.`;
  if (move.flags.includes("q")) return `${who} castled queenside.`;
  const piece = NAMES[move.piece];
  const base = move.captured
    ? `${who} played ${piece} takes ${NAMES[move.captured]} on ${move.to}`
    : `${who} played ${piece} to ${move.to}`;
  return `${base}${move.promotion ? `, promoting to ${NAMES[move.promotion]}` : ""}.`;
}
