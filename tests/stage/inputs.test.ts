import { describe, expect, it, vi } from "vitest";
import { createRig } from "@/components/boot/rig";
import { createInputs, drawMode, RESTING_FRAME } from "@/lib/stage/inputs";
import type { BootFrame } from "@/lib/stage/protocol";

const tokens = { fastMs: 120, baseMs: 240, slowMs: 480, bootMs: 960, standard: (t: number) => t, spring: (t: number) => t };
const rig = createRig({ seed: 7, motion: "full", tokens, aspect: 1.6 });
const bootFrame: BootFrame = { cubies: rig.cubies, turn: rig.turn, pose: rig.pose };
const palette = { ground: "#111111", stone: "#222222", seam: "#333333", groove: "#444444", hi: "#555555", sh: "#666666" };

describe("the stage's inputs (what the renderer reads, wherever it runs)", () => {
  it("starts with nothing to draw and the page at rest", () => {
    const inputs = createInputs();
    expect(inputs.state()).toEqual({ still: false, colours: null, field: null, boot: null });
    expect(inputs.frame()).toEqual(RESTING_FRAME);
    expect(inputs.bootFrame()).toBeNull();
  });

  it("patches state and tells React once per patch; the snapshot is stable between patches", () => {
    const inputs = createInputs();
    const heard = vi.fn();
    const stop = inputs.subscribe(heard);
    const before = inputs.state();
    expect(inputs.state()).toBe(before);
    inputs.patch({ still: true });
    expect(heard).toHaveBeenCalledTimes(1);
    expect(inputs.state()).toEqual({ still: true, colours: null, field: null, boot: null });
    expect(inputs.state()).not.toBe(before);
    stop();
    inputs.patch({ still: false });
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("takes a frame without waking React, and tells whoever asks for frames", () => {
    const inputs = createInputs();
    const rendered = vi.fn();
    const drawn = vi.fn();
    inputs.subscribe(rendered);
    const stop = inputs.onFrame(drawn);
    const frame = { ...RESTING_FRAME, scroll: 420, pointerOn: 1 };
    inputs.setFrame(frame);
    expect(inputs.frame()).toBe(frame);
    expect(rendered).not.toHaveBeenCalled();
    expect(drawn).toHaveBeenCalledTimes(1);
    stop();
    inputs.setFrame({ ...frame, scroll: 421 });
    expect(drawn).toHaveBeenCalledTimes(1);
  });

  it("takes the boot's cube for a frame the same way: no render, one draw", () => {
    const inputs = createInputs();
    const rendered = vi.fn();
    const drawn = vi.fn();
    inputs.subscribe(rendered);
    inputs.onFrame(drawn);
    inputs.setBootFrame(bootFrame);
    expect(inputs.bootFrame()).toBe(bootFrame);
    expect(rendered).not.toHaveBeenCalled();
    expect(drawn).toHaveBeenCalledTimes(1);
  });

  it("forgets the boot's cube when the boot ends, so a later boot never draws the last one's end", () => {
    const inputs = createInputs();
    inputs.patch({ boot: { palette } });
    inputs.setBootFrame(bootFrame);
    inputs.patch({ still: true });
    expect(inputs.bootFrame()).toBe(bootFrame);
    inputs.patch({ boot: null });
    expect(inputs.bootFrame()).toBeNull();
  });
});

describe("when the stage draws", () => {
  const colours = { far: "#111111", near: "#222222", live: "#333333" };
  const field = { count: 0, view: new Float32Array(0), depth: new Float32Array(0), anchor: new Float32Array(0), group: new Float32Array(0), seed: new Float32Array(0), quiet: new Float32Array(0), hero: { anchor: 0, exit: 1, vanish: { x: 0, y: 0 } } };
  const palette = { ground: "#111111", stone: "#222222", seam: "#333333", groove: "#444444", hi: "#555555", sh: "#666666" };
  const empty = { still: false, colours: null, field: null, boot: null };

  it("draws nothing while there is nothing on it", () => {
    expect(drawMode(empty)).toBe("never");
    expect(drawMode({ ...empty, still: true })).toBe("never");
    // A field without its colours is not drawn yet either.
    expect(drawMode({ ...empty, field })).toBe("never");
  });

  it("draws every frame while a field or a boot is on it", () => {
    expect(drawMode({ ...empty, field, colours })).toBe("always");
    expect(drawMode({ ...empty, boot: { palette } })).toBe("always");
  });

  it("with reduced motion, draws only when the page says something moved", () => {
    expect(drawMode({ ...empty, still: true, field, colours })).toBe("demand");
    expect(drawMode({ ...empty, still: true, boot: { palette } })).toBe("demand");
  });
});
