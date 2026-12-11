/** The furthest the card leans, in degrees. */
export const LEAN = 5;

/** The card at rest: where its centre is on screen, and its laid-out size. */
export interface CardBox {
  centreX: number;
  centreY: number;
  width: number;
  height: number;
}

const half = (value: number) => Math.max(-0.5, Math.min(0.5, value));

/**
 * How the card leans for a pointer at (x, y): towards it, the full lean when
 * the pointer is at an edge. Measured from the card's centre and its size at
 * rest, neither of which the lean itself moves, so the answer does not feed
 * back on itself.
 */
export function leanFor(x: number, y: number, box: CardBox): { rotationX: number; rotationY: number } {
  if (box.width <= 0 || box.height <= 0) return { rotationX: 0, rotationY: 0 };
  const across = half((x - box.centreX) / box.width);
  const down = half((y - box.centreY) / box.height);
  // + 0 turns a negative zero into zero.
  return { rotationX: -down * 2 * LEAN + 0, rotationY: across * 2 * LEAN + 0 };
}
