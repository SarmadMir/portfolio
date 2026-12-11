import type { Pin } from "./formations";

/**
 * What the rest of the page tells the field, without going through React:
 * plain numbers the scene reads on every frame it draws.
 */
export const fieldSignals: {
  travel: number;
  reveal: number;
  pin: Pin | undefined;
  ready: boolean;
} = {
  /** How far the Work strip has travelled, in CSS pixels. The lanes move with it, by depth. */
  travel: 0,
  /** 0 hides the field, 1 shows it. The boot holds it at 0 until it lands. */
  reveal: 1,
  /** The stretch of scroll for which the Work stage is pinned. The field stands still through it. */
  pin: undefined,
  /** True once the field's buffers exist and it can draw. The boot counts it as the last of its loading. */
  ready: false,
};

const listeners = new Set<() => void>();

/** Tell the field the page's layout changed in a way its own observers cannot see (the pin moved). */
export function relayoutField() {
  for (const listener of listeners) listener();
}

export function onFieldRelayout(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
