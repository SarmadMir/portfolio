import { Chess, type Move } from "chess.js";

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** Every legal move, with promotion always to a queen (the other three are dropped). */
export function legalMoves(game: Chess): Move[] {
  return game.moves({ verbose: true }).filter((move) => !move.promotion || move.promotion === "q");
}

function givesMate(game: Chess, move: Move): boolean {
  const next = new Chess(game.fen());
  next.move({ from: move.from, to: move.to, promotion: move.promotion });
  return next.isCheckmate();
}

/**
 * Black's reply: mate if there is one, else the capture that wins the most
 * material, else a random legal move. The random source is an argument so a
 * test can fix it. Null when there is no legal move.
 */
export function chooseMove(game: Chess, random: () => number): Move | null {
  const moves = legalMoves(game);
  if (moves.length === 0) return null;

  const mate = moves.find((move) => givesMate(game, move));
  if (mate) return mate;

  let best: Move | null = null;
  let bestValue = 0;
  for (const move of moves) {
    const value = move.captured ? VALUE[move.captured] : 0;
    if (value > bestValue) {
      best = move;
      bestValue = value;
    }
  }
  if (best) return best;

  return moves[Math.min(moves.length - 1, Math.floor(random() * moves.length))];
}
