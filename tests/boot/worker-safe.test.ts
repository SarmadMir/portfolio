import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The scene runs in the stage's worker: everything it imports must be free of the DOM.
 * Colours arrive as props, each frame's cube through `read`, and results leave through `report`.
 */
const SCENE_SIDE = [
  "BootScene.tsx",
  "colour.ts",
  "cube-object.ts",
  "face-canvas.ts",
  "face-texture.ts",
  "framing.ts",
  "loading.ts",
  "model.ts",
  "pose.ts",
  "rig.ts",
  "timeline.ts",
  "transforms.ts",
];
const FORBIDDEN = /\b(window|sessionStorage|localStorage|matchMedia|getComputedStyle|querySelector|useSharedCanvas|useReducedMotion)\b/;

const source = (file: string) =>
  readFileSync(resolve(process.cwd(), "src/components/boot", file), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

describe("the scene side of the boot is worker-safe", () => {
  it.each(SCENE_SIDE)("%s touches no DOM global", (file) => {
    const code = source(file);
    expect(FORBIDDEN.exec(code)?.[0] ?? null).toBeNull();
    if (file !== "face-canvas.ts") expect(code).not.toMatch(/\bdocument\b|HTMLCanvasElement/);
  });

  it("imports neither drei nor anything of the page's side of the boot", () => {
    for (const file of SCENE_SIDE) expect(source(file)).not.toMatch(/drei|CanvasHost|\.\/(driver|Boot|run|session|palette|arrive)"/);
  });

  it("reaches the DOM only in face-canvas.ts's fallback, behind an OffscreenCanvas check", () => {
    const code = source("face-canvas.ts");
    expect(code.indexOf("OffscreenCanvas")).toBeLessThan(code.indexOf("document.createElement"));
  });
});
