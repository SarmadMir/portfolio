import { markPath } from "@/lib/mark";

/** The cube's front face as one canvas: stone with a little noise, and the mark carved on it. */
export const FACE_PX = 1024;

/** The parts of CanvasRenderingContext2D the face uses. */
export type FaceContext = Pick<
  CanvasRenderingContext2D,
  | "drawImage"
  | "save"
  | "restore"
  | "scale"
  | "translate"
  | "stroke"
  | "fillRect"
  | "getImageData"
  | "putImageData"
  | "strokeStyle"
  | "fillStyle"
  | "lineWidth"
  | "lineJoin"
  | "lineCap"
>;

export interface Carving {
  /** The lit edge, offset one way. */
  hi: string;
  /** The shaded edge, offset the other. */
  sh: string;
  /** The groove itself, on top. */
  groove: string;
}

/** Noise amplitude on each channel, in 0–255 units: ±5. */
const NOISE = 10;
/** How far the lit and shaded strokes are offset, in the mark's 0–100 units. */
const EDGE = 1;

/** The stone with its grain of noise. Drawn once; every repaint of the face starts from it. */
export function paintBase(ctx: FaceContext, size: number, stone: string, random: () => number = Math.random): void {
  ctx.fillStyle = stone;
  ctx.fillRect(0, 0, size, size);
  const image = ctx.getImageData(0, 0, size, size);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const noise = (random() - 0.5) * NOISE;
    data[i] += noise;
    data[i + 1] += noise;
    data[i + 2] += noise;
  }
  ctx.putImageData(image, 0, 0);
}

/**
 * The face for one apex: the base, then (while the mark is on the cube) the
 * mark as three strokes, mitred joins, butt caps, width 11 in a 100 box.
 */
export function paintFace(
  ctx: FaceContext,
  base: CanvasImageSource,
  size: number,
  carving: Carving,
  apex: number,
  showMark: boolean,
  makePath: (d: string) => Path2D = (d) => new Path2D(d),
): void {
  ctx.drawImage(base, 0, 0);
  if (!showMark) return;
  const path = makePath(markPath(apex));
  const k = size / 100;
  ctx.save();
  ctx.scale(k, k);
  ctx.lineWidth = 11;
  ctx.lineJoin = "miter";
  ctx.lineCap = "butt";
  ctx.save();
  ctx.translate(EDGE, EDGE);
  ctx.strokeStyle = carving.hi;
  ctx.stroke(path);
  ctx.restore();
  ctx.save();
  ctx.translate(-EDGE, -EDGE);
  ctx.strokeStyle = carving.sh;
  ctx.stroke(path);
  ctx.restore();
  ctx.strokeStyle = carving.groove;
  ctx.stroke(path);
  ctx.restore();
}
