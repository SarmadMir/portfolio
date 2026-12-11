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

/** The frame the boot was composed in, 1440 by 900: its short side over its long side. */
const COMPOSED = 900 / 1440;
/** The most of the short side anything is fitted to, so a margin of ground stays round it. */
const MOST = 0.9;

/**
 * The share of the short side a size is fitted to, given the share it was
 * composed at. The boot was composed on a landscape screen, where the short
 * side is the height. Held upright, a phone's short side is its width, and
 * fitted to that alone the cube is small in a tall screen: there a size also
 * keeps the share of the long side it has as composed. Wherever the screen is
 * not much taller than wide, the share is the composed one.
 */
export function fill(share: number, aspect: number): number {
  if (aspect >= 1) return share;
  return Math.min(MOST, Math.max(share, (share * COMPOSED) / aspect));
}

export interface CameraPlan {
  /** While the cube solves: the whole cube spans 46% of the short side (more on a phone held upright, see fill). */
  start: number;
  /** Once squared: the face spans 62% of the short side (84% of a 375 by 812 phone's width). */
  squared: number;
  /** Inside the face: under one cubie fills the screen, so the stone is the page. */
  entered: number;
}

/** The most of the stone that is in view, on either side, when the pass ends. */
const ENTERED_VIEW = 0.9;

export function cameraPlan(aspect: number): CameraPlan {
  return {
    start: fitDistance(5.4, fill(0.46, aspect), aspect),
    squared: FACE_Z + fitDistance(FACE_SIZE, fill(0.62, aspect), aspect),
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
