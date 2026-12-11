import { Chess } from "chess.js";
import { STORY, within } from "../story";
import { applyMove, startPosition, type Position } from "./board";

/**
 * The board's title screen, told by the page's scroll: the start position,
 * then an opening played a move at a time, then its position for the
 * visitor's turn (White to move). Each piece keeps its id, so a move is the
 * piece travelling, and Play sends every piece home the same way.
 */
export const DEMO_OPENING = ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5"] as const;

let cached: Position[] | null = null;

/** The start, then the position after each move of the opening. */
export function demoPositions(): Position[] {
  if (cached) return cached;
  const rules = new Chess();
  const positions = [startPosition()];
  for (const san of DEMO_OPENING) positions.push(applyMove(positions[positions.length - 1], rules.move(san)));
  cached = positions;
  return positions;
}

/** Which of demoPositions() the progress shows: the moves fall at even steps through the play, after a beat. */
export function demoIndex(progress: number): number {
  const moves = DEMO_OPENING.length;
  if (progress < STORY.setup) return 0;
  if (progress >= STORY.play) return moves;
  return Math.min(moves, Math.floor(within(progress, STORY.setup, STORY.play) * (moves + 1)));
}
