/**
 * Play: what Sarmad does away from the keyboard, told as two things to play.
 * The copy states what he has said (he plays both) and how each one works.
 * Anything personal he has not supplied stays [placeholder].
 */
export const PLAY = {
  basketball: {
    title: "Basketball",
    tag: "Free throw",
    line: "Sarmad plays basketball. [placeholder: where, how often, since when]",
    how: "Drag back from the ball and release. Or aim with the arrow keys and shoot with space.",
  },
  chess: {
    title: "Chess",
    tag: "You are White",
    line: "Sarmad plays chess. [placeholder: where he plays, a favourite opening]",
    how: "Pick a piece, then a square. Or move with the arrow keys and press Enter.",
  },
} as const;
