import { Chess, type Move, type PieceSymbol, type Square } from "chess.js";

/** Material in centipawns. The king is never counted: it cannot be captured. */
const VALUE: Record<PieceSymbol, number> = { p: 100, n: 300, b: 300, r: 500, q: 900, k: 0 };

/** Squares that matter in the opening: the four in the middle, then the ring round them. */
const CENTRE = new Set(["d4", "e4", "d5", "e5"]);
const NEAR_CENTRE = new Set(["c3", "d3", "e3", "f3", "c4", "f4", "c5", "f5", "c6", "d6", "e6", "f6"]);

/** The opening lasts this many of Black's moves. */
const OPENING_MOVES = 10;
/** The most the random nudge can add, in centipawns: it only reorders moves that are close. */
const VARIETY = 12;

/** Every legal move, with promotion always to a queen (the other three are dropped). */
export function legalMoves(game: Chess): Move[] {
  return game.moves({ verbose: true }).filter((move) => !move.promotion || move.promotion === "q");
}

/** What the move wins or loses by exchange, judged one ply deep from the position after it. */
function exchange(after: Chess, move: Move): number {
  const gain = move.captured ? VALUE[move.captured] : 0;
  const moved = move.promotion ? VALUE.q : VALUE[move.piece];
  const takers = after.attackers(move.to, "w");
  if (takers.length === 0) return gain;
  const cheapest = Math.min(...takers.map((square) => VALUE[after.get(square as Square)?.type ?? "k"] || VALUE.q));
  const defended = after.attackers(move.to, "b").length > 0;
  // Defended: the piece is traded, so it only loses what the taker is worth less than it.
  // Undefended: the piece is simply lost.
  const loss = defended ? Math.max(0, moved - cheapest) : moved;
  return gain - loss;
}

/** Opening sense: bring pieces out, claim the centre, castle, and do not waste moves. */
function opening(move: Move, fullmove: number): number {
  if (fullmove > OPENING_MOVES) return CENTRE.has(move.to) ? 8 : 0;
  let score = 0;
  if (move.flags.includes("k") || move.flags.includes("q")) return 45;
  if ((move.piece === "n" || move.piece === "b") && move.from[1] === "8") score += 35;
  if (CENTRE.has(move.to)) score += 25;
  else if (NEAR_CENTRE.has(move.to)) score += 10;
  if (move.piece === "p" && (move.from[0] === "a" || move.from[0] === "h")) score -= 20;
  if (move.piece === "q" && fullmove < 5) score -= 25;
  if (move.piece === "r") score -= 15;
  if (move.piece === "k") score -= 40;
  return score;
}

/**
 * Black's reply, from one ply of search: a mate in one if there is one; otherwise each move is
 * scored by the exchange it makes (the most valuable victim taken, a piece not left where it is
 * taken for less), plus opening sense, plus a small nudge from `random` so equal moves vary.
 * The random source is an argument so a test can seed it. Null when there is no legal move.
 */
export function chooseMove(game: Chess, random: () => number): Move | null {
  const moves = legalMoves(game);
  if (moves.length === 0) return null;

  // One scratch board, stepped forward and back, instead of a new one per move.
  const scratch = new Chess(game.fen());
  const fullmove = Number(game.fen().split(" ")[5]) || 1;

  let best: Move | null = null;
  let bestScore = -Infinity;
  for (const move of moves) {
    scratch.move({ from: move.from, to: move.to, promotion: move.promotion });
    if (scratch.isCheckmate()) {
      scratch.undo();
      return move;
    }
    let score = exchange(scratch, move) + opening(move, fullmove);
    // Least valuable attacker first among equal captures.
    if (move.captured) score -= VALUE[move.piece] / 100;
    if (scratch.inCheck()) score += 10;
    scratch.undo();
    score += random() * VARIETY;
    if (score > bestScore) {
      best = move;
      bestScore = score;
    }
  }
  return best;
}
