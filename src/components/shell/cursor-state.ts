/**
 * The cursor's dot, as pure rules: what it does over whatever is under the
 * pointer. It grows over anything that can be pressed and leaves where text is
 * typed, so it never sits on a caret.
 */

export type CursorLook = "rest" | "over" | "away";

/** Fields the visitor types into, and the labels that send the caret there. */
const TYPED =
  "textarea, select, [contenteditable]:not([contenteditable='false']), label, input:not([type='button'], [type='submit'], [type='reset'], [type='checkbox'], [type='radio'], [type='range'], [type='file'], [type='color'], [type='image'])";

/** Things a press does something to. */
const PRESSED = "a[href], button, input, summary, [role='button'], [role='link'], [role='tab'], [role='menuitem']";

export function cursorOver(target: Element | null): CursorLook {
  if (!target) return "rest";
  if (target.closest(TYPED)) return "away";
  const pressed = target.closest(PRESSED);
  if (!pressed || pressed.matches(":disabled, [aria-disabled='true']")) return "rest";
  return "over";
}
