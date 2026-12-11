/**
 * What the rest of the page tells the field, without going through React:
 * plain numbers the scene reads on every frame it draws.
 */
export const fieldSignals = {
  /** How far the Work strip has travelled, in CSS pixels. The lanes move with it, by depth. */
  travel: 0,
  /** 0 hides the field, 1 shows it. The boot holds it at 0 until it lands. */
  reveal: 1,
};
