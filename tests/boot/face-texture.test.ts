import { describe, expect, it } from "vitest";
import { FACE_PX, paintBase, paintFace, type FaceContext } from "@/components/boot/face-texture";
import { markPath } from "@/lib/mark";

/** A 2D context that records what it is asked to do. */
function recorder() {
  const log: string[] = [];
  const state = { strokeStyle: "", fillStyle: "", lineWidth: 0, lineJoin: "", lineCap: "" };
  const pixels = new Uint8ClampedArray([100, 100, 100, 255, 10, 20, 30, 255]);
  const ctx = {
    drawImage: () => log.push("drawImage"),
    save: () => log.push("save"),
    restore: () => log.push("restore"),
    scale: (x: number, y: number) => log.push(`scale ${x} ${y}`),
    translate: (x: number, y: number) => log.push(`translate ${x} ${y}`),
    stroke: (path: unknown) => log.push(`stroke ${state.strokeStyle} ${state.lineWidth} ${state.lineJoin} ${state.lineCap} ${String(path)}`),
    fillRect: (x: number, y: number, w: number, h: number) => log.push(`fillRect ${state.fillStyle} ${x} ${y} ${w} ${h}`),
    getImageData: () => ({ data: pixels }),
    putImageData: () => log.push("putImageData"),
    set strokeStyle(value: string) {
      state.strokeStyle = value;
    },
    set fillStyle(value: string) {
      state.fillStyle = value;
    },
    set lineWidth(value: number) {
      state.lineWidth = value;
    },
    set lineJoin(value: string) {
      state.lineJoin = value;
    },
    set lineCap(value: string) {
      state.lineCap = value;
    },
  } as unknown as FaceContext;
  return { ctx, log, pixels };
}

const palette = { hi: "#31353c", sh: "#08090b", groove: "#121417" };
const makePath = (d: string) => `path(${d})` as unknown as Path2D;

describe("the face texture", () => {
  it("is a 1024 square", () => {
    expect(FACE_PX).toBe(1024);
  });

  it("starts from the stone, with a little noise on every channel", () => {
    const { ctx, log, pixels } = recorder();
    // Noise draws -0.5, 0.5: ±5 on the channels.
    const draws = [0, 1];
    paintBase(ctx, 2, "#2a2d33", () => draws.shift() ?? 0.5);
    expect(log[0]).toBe("fillRect #2a2d33 0 0 2 2");
    expect(log).toContain("putImageData");
    expect([...pixels.slice(0, 3)]).toEqual([95, 95, 95]);
    expect([...pixels.slice(4, 7)]).toEqual([15, 25, 35]);
    expect(pixels[3]).toBe(255);
  });

  it("with the mark off is the base alone", () => {
    const { ctx, log } = recorder();
    paintFace(ctx, {} as CanvasImageSource, FACE_PX, palette, 70, false, makePath);
    expect(log).toEqual(["drawImage"]);
  });

  it("draws the mark as three strokes: a highlight one way, a shade the other, the groove on top", () => {
    const { ctx, log } = recorder();
    paintFace(ctx, {} as CanvasImageSource, FACE_PX, palette, 70, true, makePath);
    const d = `path(${markPath(70)})`;
    expect(log).toEqual([
      "drawImage",
      "save",
      `scale ${FACE_PX / 100} ${FACE_PX / 100}`,
      "save",
      "translate 1 1",
      `stroke #31353c 11 miter butt ${d}`,
      "restore",
      "save",
      "translate -1 -1",
      `stroke #08090b 11 miter butt ${d}`,
      "restore",
      `stroke #121417 11 miter butt ${d}`,
      "restore",
    ]);
  });

  it("bends the chevron by the apex alone", () => {
    const flat = recorder();
    const bent = recorder();
    paintFace(flat.ctx, {} as CanvasImageSource, FACE_PX, palette, 50, true, makePath);
    paintFace(bent.ctx, {} as CanvasImageSource, FACE_PX, palette, 70, true, makePath);
    expect(flat.log.at(-2)).toContain("L50 50 L83 50");
    expect(bent.log.at(-2)).toContain("L50 70 L83 50");
  });
});
