"use client";

import { Chess as Rules } from "chess.js";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useReducedMotion } from "@/lib/motion/useReducedMotion";
import type { GameProps } from "../GameSlot";
import { followStory } from "../story";
import { describeMove } from "./announce";
import { applyMove, focusReducer, indexOfSquare, SIZE, squareName, startPosition, type PiecePlace } from "./board";
import { demoIndex, demoPositions } from "./demo";
import { chooseMove } from "./opponent";
import { Piece, pieceName } from "./pieces";

/** The "thinking" beat before Black answers. */
const REPLY_MS = 480;

/**
 * A minimal chess board; the visitor plays White. The game is plain React
 * state (a FEN plus the pieces and the last move), and rules come from a
 * fresh chess.js instance built where they are needed, never mutated.
 */
export default function Chess({ started, onLive }: GameProps) {
  const reduced = useReducedMotion();
  const [position, setPosition] = useState(startPosition);
  const [selected, setSelected] = useState<number | null>(null);
  /** What to say before the turn line: Black's reply in words, or that a move was refused. Cleared by the next action. */
  const [notice, setNotice] = useState<string | null>(null);
  const [focus, setFocus] = useState(() => indexOfSquare("e2"));
  const squares = useRef<(HTMLButtonElement | null)[]>([]);
  const boardRef = useRef<HTMLDivElement>(null);
  /** Which of the demo's positions the beat's story shows, while the game has not started; null with no story. */
  const [demo, setDemo] = useState<number | null>(null);

  useEffect(() => {
    if (started) return;
    return followStory(boardRef.current, (progress) => setDemo(progress === null ? null : demoIndex(progress)));
  }, [started]);

  // The title screen plays the story; once started, the board is the visitor's game.
  const shown = !started && demo !== null ? demoPositions()[demo] : position;

  const game = useMemo(() => new Rules(position.fen), [position.fen]);
  const over = game.isGameOver();
  const thinking = started && !over && game.turn() === "b";
  const yourTurn = started && !over && game.turn() === "w";

  const byIndex = useMemo(() => {
    const map = new Map<number, PiecePlace>();
    for (const piece of shown.pieces) map.set(indexOfSquare(piece.square), piece);
    return map;
  }, [shown]);

  const targets = useMemo(() => {
    const found = new Set<number>();
    if (selected === null || !yourTurn) return found;
    for (const move of game.moves({ square: squareName(selected), verbose: true })) {
      found.add(indexOfSquare(move.to));
    }
    return found;
  }, [game, selected, yourTurn]);

  // Black answers after a beat. Changing the position (a reset, or the reply
  // itself) or unmounting clears the timer.
  useEffect(() => {
    if (!thinking) return;
    const timer = setTimeout(() => {
      const move = chooseMove(new Rules(position.fen), Math.random);
      if (move) {
        setPosition(applyMove(position, move));
        setNotice(describeMove(move));
      }
    }, REPLY_MS);
    return () => clearTimeout(timer);
  }, [thinking, position]);

  // After Play, the keyboard starts on e2.
  useEffect(() => {
    if (!started) return;
    squares.current[indexOfSquare("e2")]?.focus();
    onLive();
  }, [started, onLive]);

  const choose = (index: number) => {
    if (!yourTurn) return;
    setNotice(null);
    if (selected !== null && targets.has(index)) {
      const move = game.moves({ square: squareName(selected), verbose: true }).find((m) => m.to === squareName(index));
      if (move) {
        const next = new Rules(position.fen).move({ from: move.from, to: move.to, promotion: "q" });
        setPosition(applyMove(position, next));
      }
      setSelected(null);
      return;
    }
    const piece = byIndex.get(index);
    const own = piece?.color === "w";
    // A piece is chosen and the square is neither one of its moves nor another of your pieces.
    if (selected !== null && index !== selected && !own) setNotice("That move is not allowed.");
    setSelected(own && index !== selected ? index : null);
  };

  const reset = () => {
    setPosition(startPosition());
    setSelected(null);
    setNotice(null);
    setFocus(indexOfSquare("e2"));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      setSelected(null);
      setNotice(null);
      return;
    }
    const next = focusReducer(focus, event.key);
    if (next === focus && !event.key.startsWith("Arrow")) return;
    event.preventDefault();
    setFocus(next);
    squares.current[next]?.focus();
  };

  const lead = notice ? `${notice} ` : "";
  const status = !started
    ? "Press Play to start"
    : game.isCheckmate()
      ? `${lead}Checkmate. ${game.turn() === "b" ? "White" : "Black"} wins.`
      : over
        ? `${lead}Draw.`
        : thinking
          ? "Black is thinking"
          : `${lead}${game.inCheck() ? "Check. " : ""}Your move.`;

  const label = (index: number) => {
    const piece = byIndex.get(index);
    const parts = [squareName(index), piece ? pieceName(piece.type, piece.color) : "empty"];
    if (targets.has(index)) parts.push("legal move");
    if (index === selected) parts.push("selected");
    return parts.join(", ");
  };

  return (
    <div className="w-full">
      <div ref={boardRef} className="relative aspect-square w-full overflow-hidden rounded-md ring-line">
        <div role="group" aria-label="Chess board" onKeyDown={onKeyDown} className="grid size-full grid-cols-8">
          {Array.from({ length: SIZE * SIZE }, (_, index) => {
            const dark = (Math.floor(index / SIZE) + (index % SIZE)) % 2 === 1;
            const name = squareName(index);
            const isLast = shown.last?.from === name || shown.last?.to === name;
            const ring =
              index === selected
                ? "shadow-[inset_0_0_0_2px_var(--accent-text)]"
                : isLast
                  ? "shadow-[inset_0_0_0_1px_var(--line-strong)]"
                  : "";
            return (
              <button
                key={index}
                ref={(element) => {
                  squares.current[index] = element;
                }}
                type="button"
                disabled={!started}
                tabIndex={index === focus ? 0 : -1}
                aria-label={label(index)}
                onFocus={() => setFocus(index)}
                onClick={() => choose(index)}
                className={`relative flex items-center justify-center transition-colors t-fast ease-standard hover:bg-ground focus-visible:-outline-offset-2 ${
                  dark ? "bg-surface-2" : "bg-surface"
                } ${ring}`}
              >
                {targets.has(index) &&
                  (byIndex.has(index) ? (
                    <span className="absolute inset-1 rounded-pill shadow-[inset_0_0_0_2px_var(--ink-2)]" />
                  ) : (
                    <span className="size-3 rounded-pill bg-ink-2" />
                  ))}
              </button>
            );
          })}
        </div>

        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          {shown.pieces.map((piece) => {
            const index = indexOfSquare(piece.square);
            return (
              <div
                key={piece.id}
                data-piece={piece.id}
                data-square={piece.square}
                className={`absolute left-0 top-0 p-1 ${reduced ? "" : "transition-transform t-base ease-standard"}`}
                style={{
                  width: "12.5%",
                  height: "12.5%",
                  transform: `translate(${(index % SIZE) * 100}%, ${Math.floor(index / SIZE) * 100}%)`,
                }}
              >
                <Piece type={piece.type} color={piece.color} className="size-full" />
              </div>
            );
          })}
        </div>

      </div>

      <div className="mt-3 flex items-center justify-between gap-4">
        <p aria-live="polite" className="type-small text-ink-2">
          {status}
        </p>
        <button type="button" className="btn btn-ghost min-h-12" disabled={!started} onClick={reset}>
          Reset
        </button>
      </div>
    </div>
  );
}
