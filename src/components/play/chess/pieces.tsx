import type { Color, PieceSymbol } from "chess.js";

/*
 * Six silhouettes, each one closed polygon in a 0 0 100 100 box so an outline
 * has no inner seams. White is always the light side and Black the dark one,
 * as the board's "You are White" promises: one side is solid, the other the
 * same shape as an outline filled with the surface. On basalt ink is the light
 * colour, so White is solid ink; on limestone ink is the dark one, so there
 * Black is solid and White the outline.
 */
const SHAPES: Record<PieceSymbol, string> = {
  p: "M50 18 L61 26 L61 38 L55 46 L66 74 L74 78 V86 H26 V78 L34 74 L45 46 L39 38 V26 Z",
  r: "M24 14 H38 V24 H44 V14 H56 V24 H62 V14 H76 V34 L66 42 L68 72 L76 78 V86 H24 V78 L32 72 L34 42 L24 34 Z",
  n: "M28 86 V76 L44 60 L36 54 L20 56 L14 46 L38 24 L42 10 L52 20 L66 28 L78 48 L76 86 Z",
  b: "M50 4 L61 17 L62 19 L50 29 L65 29 L66 38 L58 46 L70 51 V58 L60 61 L66 74 L76 78 V86 H24 V78 L34 74 L40 61 L30 58 V51 L42 46 L34 38 L35 26 L39 17 Z",
  q: "M16 30 L32 54 L38 18 L50 48 L62 18 L68 54 L84 30 L76 74 L82 78 V86 H18 V78 L24 74 Z",
  k: "M46 8 H54 V16 H62 V24 H54 V34 L70 46 L66 74 L78 78 V86 H22 V78 L34 74 L30 46 L46 34 V24 H38 V16 H46 Z",
};

const NAMES: Record<PieceSymbol, string> = {
  p: "pawn",
  r: "rook",
  n: "knight",
  b: "bishop",
  q: "queen",
  k: "king",
};

export function pieceName(type: PieceSymbol, color: Color): string {
  return `${color === "w" ? "white" : "black"} ${NAMES[type]}`;
}

/** Decoration: the square's button carries the name. */
const SOLID = "fill-ink stroke-none";
const OUTLINE = "fill-surface stroke-ink";
const LOOK: Record<Color, string> = {
  w: `${SOLID} theme-light:fill-surface theme-light:stroke-ink`,
  b: `${OUTLINE} theme-light:fill-ink theme-light:stroke-none`,
};

export function Piece({ type, color, className }: { type: PieceSymbol; color: Color; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false" className={className}>
      <path d={SHAPES[type]} className={LOOK[color]} strokeWidth={6} strokeLinejoin="round" />
    </svg>
  );
}
