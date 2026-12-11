/**
 * Canvas drawing for the free throw. It takes a 2D context and a palette and draws one frame;
 * it keeps no state and touches no DOM, so the static title screen and every game frame use it.
 */
import { BALL_R, BOARD, RIM, WORLD_W, type Point } from "./physics";

/** Colours read from the CSS variables, as the browser resolves them. */
export interface Palette {
  lineStrong: string;
  ink: string;
  ink2: string;
  accentText: string;
}

/** Maps world units (y up from the floor) to CSS pixels. */
export interface View {
  width: number;
  height: number;
  scale: number;
  /** Pixel row of the floor line. */
  floorPx: number;
}

export interface Scene {
  ball: Point;
  /** Ball spin in radians; the caller keeps it 0 under reduced motion. */
  spin: number;
  /** Dotted preview points, or null when not aiming. */
  preview: Point[] | null;
  /** 0 to 1: how much of the made-shot accent sits over the rim and ball. */
  flash: number;
}

/** Floor sits this far above the bottom edge, in world units. */
const FLOOR_MARGIN = 8;

const LINE = 2;
const NET_LINE = 1;
const DOT_R = 2;

export function makeView(width: number, height: number): View {
  const scale = width / WORLD_W;
  return { width, height, scale, floorPx: height - FLOOR_MARGIN * scale };
}

export function toPixel(view: View, p: Point): Point {
  return { x: p.x * view.scale, y: view.floorPx - p.y * view.scale };
}

/** The inverse of toPixel, for pointer positions relative to the canvas. */
export function toWorld(view: View, px: number, py: number): Point {
  return { x: px / view.scale, y: (view.floorPx - py) / view.scale };
}

function line(ctx: CanvasRenderingContext2D, view: View, a: Point, b: Point) {
  const from = toPixel(view, a);
  const to = toPixel(view, b);
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
}

/** Back edge of the net, a little narrower than the rim. */
const NET_DROP = 9;
const NET_INSET = 3;
const NET_LINES = 5;

function drawRim(ctx: CanvasRenderingContext2D, view: View, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = LINE;
  ctx.beginPath();
  line(ctx, view, { x: RIM.frontX, y: RIM.y }, { x: BOARD.x, y: RIM.y });
  ctx.stroke();
}

function drawBall(ctx: CanvasRenderingContext2D, view: View, ball: Point, spin: number, color: string) {
  const c = toPixel(view, ball);
  const r = BALL_R * view.scale;
  ctx.strokeStyle = color;
  ctx.lineWidth = LINE;
  ctx.beginPath();
  ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
  ctx.stroke();
  // One seam: a diameter that turns with the ball.
  ctx.beginPath();
  ctx.moveTo(c.x - Math.cos(spin) * r, c.y - Math.sin(spin) * r);
  ctx.lineTo(c.x + Math.cos(spin) * r, c.y + Math.sin(spin) * r);
  ctx.stroke();
}

export function drawScene(ctx: CanvasRenderingContext2D, view: View, scene: Scene, palette: Palette): void {
  ctx.clearRect(0, 0, view.width, view.height);
  ctx.lineCap = "round";

  // Floor and backboard.
  ctx.strokeStyle = palette.lineStrong;
  ctx.lineWidth = LINE;
  ctx.beginPath();
  ctx.moveTo(0, view.floorPx);
  ctx.lineTo(view.width, view.floorPx);
  line(ctx, view, { x: BOARD.x, y: BOARD.y0 }, { x: BOARD.x, y: BOARD.y1 });
  ctx.stroke();

  drawRim(ctx, view, palette.lineStrong);

  // Net: thin lines from the rim down to a narrower ring.
  ctx.lineWidth = NET_LINE;
  ctx.beginPath();
  const span = BOARD.x - RIM.frontX;
  for (let i = 0; i < NET_LINES; i++) {
    const t = i / (NET_LINES - 1);
    const top = { x: RIM.frontX + span * t, y: RIM.y };
    const bottom = { x: RIM.frontX + NET_INSET + (span - 2 * NET_INSET) * t, y: RIM.y - NET_DROP };
    line(ctx, view, top, bottom);
  }
  ctx.stroke();

  // Preview: dots that fade out along the arc. The first point is the ball, so it is skipped.
  if (scene.preview && scene.preview.length > 1) {
    ctx.fillStyle = palette.ink2;
    const last = scene.preview.length - 1;
    ctx.globalAlpha = 1;
    for (let i = 1; i <= last; i++) {
      ctx.globalAlpha = 1 - i / (last + 1);
      const p = toPixel(view, scene.preview[i]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, DOT_R, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawBall(ctx, view, scene.ball, scene.spin, palette.ink);

  // Made shot: the one live colour, laid over the rim and the ball.
  if (scene.flash > 0) {
    ctx.globalAlpha = scene.flash;
    drawRim(ctx, view, palette.accentText);
    drawBall(ctx, view, scene.ball, scene.spin, palette.accentText);
    ctx.globalAlpha = 1;
  }
}
