/**
 * Whether a WebGL context can be made here, asked before three is run. Without
 * one (no GPU and no software fallback, or Safari 16's workers) three would
 * throw as its renderer is made and log for each try; on the page it would also
 * have been parsed and run on the page's thread for nothing. No three here.
 */

interface Surface {
  getContext(kind: string): unknown;
}

interface TrialContext {
  getExtension(name: string): { loseContext(): void } | null;
}

/** A small surface where three would draw: a canvas on the page, an OffscreenCanvas in a worker. */
function defaultSurface(): Surface | null {
  if (typeof document !== "undefined") return document.createElement("canvas");
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(1, 1);
  return null;
}

export function canMakeWebGL(make: () => Surface | null = defaultSurface): boolean {
  try {
    const surface = make();
    if (!surface) return false;
    const gl = (surface.getContext("webgl2") ?? surface.getContext("webgl")) as TrialContext | null;
    if (!gl) return false;
    // The trial context is given back at once: browsers keep only a few live contexts.
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}
