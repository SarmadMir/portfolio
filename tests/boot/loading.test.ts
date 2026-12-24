import { describe, expect, it } from "vitest";
import { MILESTONES, STALL_LIMIT_MS, loadProgress, stalled, type Milestones } from "@/components/boot/loading";
import { SCRAMBLE_LENGTH } from "@/components/boot/model";
import { targetTurns } from "@/components/boot/timeline";

const none = (): Milestones => ({ fonts: false, chunk: false, canvas: false, texture: false, field: false });

describe("load progress", () => {
  it("is the weight of what has arrived, 0 to 100", () => {
    expect(loadProgress(none())).toBe(0);
    expect(loadProgress({ ...none(), fonts: true })).toBe(MILESTONES.fonts);
    expect(loadProgress({ fonts: true, chunk: true, canvas: true, texture: true, field: true })).toBe(100);
  });

  it("weighs five real things: fonts, the three.js chunk, the canvas, the cube's texture, the field's data", () => {
    expect(Object.keys(MILESTONES)).toEqual(["fonts", "chunk", "canvas", "texture", "field"]);
    expect(Object.values(MILESTONES).reduce((sum, weight) => sum + weight, 0)).toBe(100);
  });

  it("does not move for a milestone that has not arrived: a stalled load stalls the cube", () => {
    const some = { ...none(), fonts: true, chunk: true, canvas: true, texture: true };
    expect(loadProgress(some)).toBe(100 - MILESTONES.field);
    expect(loadProgress(some)).toBeLessThan(100);
  });

  it("releases the turns at different milestones: the first can play while the load is still coming in", () => {
    // Cumulative weights, in arrival order, must not all jump past the same turn thresholds.
    let sum = 0;
    const steps = Object.values(MILESTONES).map((weight) => (sum += weight));
    expect(new Set(steps.map((step) => targetTurns(step, SCRAMBLE_LENGTH))).size).toBe(SCRAMBLE_LENGTH + 1);
  });
});

describe("a load that never finishes", () => {
  it("is given up on after the stall limit, so a missing WebGL or a failed chunk cannot hold the page", () => {
    expect(stalled(STALL_LIMIT_MS - 1)).toBe(false);
    expect(stalled(STALL_LIMIT_MS)).toBe(true);
    expect(STALL_LIMIT_MS).toBeGreaterThanOrEqual(8000);
  });
});
