/**
 * The boot plays once per session. sessionStorage remembers it; a tiny script
 * in <head> (the theme bootstrap's mechanism) turns that into data-boot="done"
 * on <html> before first paint, and the stylesheet hides the veil for it, so a
 * later load shows no flash of cover.
 *
 * data-boot on <html>:
 *   (absent)  a first visit: the veil covers the page
 *   "running" the cube is on screen above the veil
 *   "fading"  reduced motion's cross-fade
 *   "done"    the page is showing
 */
export const BOOT_STORAGE_KEY = "boot";
export const BOOT_SEEN_VALUE = "seen";
export const BOOT_ATTRIBUTE = "data-boot";

type ReadableStorage = Pick<Storage, "getItem">;
type WritableStorage = Pick<Storage, "setItem">;

export function hasSeenBoot(storage: ReadableStorage): boolean {
  try {
    return storage.getItem(BOOT_STORAGE_KEY) === BOOT_SEEN_VALUE;
  } catch {
    return false;
  }
}

export function markBootSeen(storage: WritableStorage): void {
  try {
    storage.setItem(BOOT_STORAGE_KEY, BOOT_SEEN_VALUE);
  } catch {
    // Storage is blocked: the boot plays on every load, which is the safe side.
  }
}

/** Same rule as hasSeenBoot, written out because it runs before any module loads (tests/boot/session.test.ts keeps them equal). */
export const bootInitScript = `(function(){try{if(sessionStorage.getItem(${JSON.stringify(
  BOOT_STORAGE_KEY,
)})===${JSON.stringify(BOOT_SEEN_VALUE)})document.documentElement.setAttribute(${JSON.stringify(
  BOOT_ATTRIBUTE,
)},"done")}catch(e){}})()`;
