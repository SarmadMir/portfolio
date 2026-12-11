import { CanvasTexture } from "three";
import type { CubePalette, FaceTexture } from "./cube-object";
import { FACE_PX, paintBase, paintFace, type FaceContext } from "./face-texture";

type Surface = HTMLCanvasElement | OffscreenCanvas;

/**
 * A square canvas: an OffscreenCanvas wherever there is one (every worker, and
 * current browsers), a DOM canvas only where there is not. The DOM branch is
 * the one place this module touches `document`, and only when it is reached.
 */
export function makeSurface(size: number): Surface {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(size, size);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  return canvas;
}

function contextOf(surface: Surface): FaceContext {
  const ctx = surface.getContext("2d");
  if (!ctx) throw new Error("A 2D canvas is needed for the cube's face");
  return ctx as FaceContext;
}

/**
 * The front face's canvas texture: a base of stone and noise drawn once, and a
 * repaint that lays the carved mark over a copy of it. The texture is left as
 * raw numbers (no colour space), like the rest of the boot.
 */
export function createFaceTexture(palette: CubePalette, surface: (size: number) => Surface = makeSurface): FaceTexture {
  const face = surface(FACE_PX);
  const base = surface(FACE_PX);
  const faceCtx = contextOf(face);
  paintBase(contextOf(base), FACE_PX, palette.stone);

  const texture = new CanvasTexture(face as HTMLCanvasElement);
  texture.anisotropy = 4;

  return {
    texture,
    repaint(apex, showMark) {
      paintFace(faceCtx, base as CanvasImageSource, FACE_PX, palette, apex, showMark);
      texture.needsUpdate = true;
    },
  };
}
