/**
 * The seam mark's geometry: one groove on the cube's 3×3 front face, a square
 * serpentine on the cell-centre lattice whose middle bar bends into a chevron.
 * Flat it reads S; bent it reads M. The bend is one number, the apex.
 *
 * Literals, not a read of tokens.json: this module ships to the browser.
 * tests/shell/mark.test.tsx keeps them equal to the design system's tokens.
 */

/** Stroke width in viewBox units. */
export const MARK_STROKE = 11;
/** The chevron's apex when flat: the S. The loader state, and the Home slot on hover and focus. */
export const MARK_APEX_S = 50;
/** The apex when bent: the M. The resting state everywhere after boot. */
export const MARK_APEX_M = 70;
/** The mark's box: 0 0 100 100. */
export const MARK_BOX = 100;

/** The path for a given apex, in the 0 0 100 100 box. Only the apex ever moves. */
export function markPath(apex: number = MARK_APEX_M): string {
  return `M83 17 H17 V50 L50 ${Number(apex.toFixed(2))} L83 50 V83 H17`;
}
