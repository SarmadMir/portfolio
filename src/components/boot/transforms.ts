import { inLayer, type Cubie, type Move, type Vec3 } from "./model";

/**
 * 4×4 matrices for the cube, column-major like three.js. The scene places
 * each cubie with these, straight from the model.
 */
export type Mat4 = number[];

const AXES: readonly Vec3[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

export function multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Array<number>(16);
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) sum += a[k * 4 + row] * b[column * 4 + k];
      out[column * 4 + row] = sum;
    }
  }
  return out;
}

/** Right-handed rotation about a unit axis. */
function rotation([x, y, z]: Vec3, angle: number): Mat4 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;
  return [
    t * x * x + c, t * x * y + s * z, t * x * z - s * y, 0,
    t * x * y - s * z, t * y * y + c, t * y * z + s * x, 0,
    t * x * z + s * y, t * y * z - s * x, t * z * z + c, 0,
    0, 0, 0, 1,
  ];
}

/** Where a cubie is drawn: the turn in flight (if its layer is turning) · its cell · its orientation · its size. */
export function cubieMatrix(cubie: Cubie, turn: { move: Move; angle: number } | null, scale: number): Mat4 {
  const [p, o] = [cubie.position, cubie.orientation];
  // Orientation is row-major; place it column-major, scaled.
  const placed: Mat4 = [
    o[0] * scale, o[3] * scale, o[6] * scale, 0,
    o[1] * scale, o[4] * scale, o[7] * scale, 0,
    o[2] * scale, o[5] * scale, o[8] * scale, 0,
    p[0], p[1], p[2], 1,
  ];
  if (!turn || !inLayer(cubie, turn.move)) return placed;
  return multiply(rotation(AXES[turn.move.axis], turn.angle), placed);
}

export function transformPoint(m: Mat4, [x, y, z]: Vec3): Vec3 {
  return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
}
