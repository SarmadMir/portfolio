/**
 * Camera and pose for the boot, as plain numbers: the prototype's lens, its
 * three-quarter start pose and the three camera distances (while the cube
 * solves, once it is squared to the face, and inside the face).
 *
 * World units: one cubie cell is 1, the cube is 3 across and sits at the
 * origin. The camera stays on the +z axis looking at the origin.
 */

export const FOV_DEG = 30;
const TAN = Math.tan((FOV_DEG * Math.PI) / 360);

/** The cube's pose when the solve starts and until it squares to the camera. Radians. */
export const START_ROT = { x: 0.42, y: -0.62 } as const;

/** z of the front face's surface: a cubie's centre at 1 plus half of its 0.96 edge. */
export const FACE_Z = 1.48;
/** The cube's face, in cells. */
const FACE_SIZE = 3;

/** How far back the camera stands for `size` world units to span `fill` of the short side. */
export function fitDistance(size: number, fill: number, aspect: number): number {
  return size / (fill * 2 * TAN * Math.min(1, aspect));
}

export interface CameraPlan {
  /** While the cube solves: the whole cube spans 46% of the short side. */
  start: number;
  /** Once squared: the face spans 62% of the short side. */
  squared: number;
  /** Inside the face: under one cubie fills the screen, so the stone is the page. */
  entered: number;
}

/** The most of the stone that is in view, on either side, when the pass ends. */
const ENTERED_VIEW = 0.9;

export function cameraPlan(aspect: number): CameraPlan {
  return {
    start: fitDistance(5.4, 0.46, aspect),
    squared: FACE_Z + fitDistance(FACE_SIZE, 0.62, aspect),
    entered: FACE_Z + ENTERED_VIEW / Math.max(1, aspect) / (2 * TAN),
  };
}

export interface ScreenRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where the 3×3 front face lands on the screen with the cube squared and the camera at `cameraZ`. */
export function faceRect(aspect: number, cameraZ: number, width: number, height: number): ScreenRect {
  const half = FACE_SIZE / 2;
  const distance = cameraZ - FACE_Z;
  // The face's corner in normalised device coordinates: the lens spans 2·TAN·distance vertically.
  const ndcY = half / (distance * TAN);
  const ndcX = half / (distance * TAN * aspect);
  return {
    x: ((1 - ndcX) / 2) * width,
    y: ((1 - ndcY) / 2) * height,
    w: ndcX * width,
    h: ndcY * height,
  };
}
