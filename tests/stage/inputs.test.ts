import { describe, expect, it, vi } from "vitest";
import { createInputs, RESTING_FRAME } from "@/lib/stage/inputs";

describe("the stage's inputs (what the renderer reads, wherever it runs)", () => {
  it("starts with nothing to draw and the page at rest", () => {
    const inputs = createInputs();
    expect(inputs.state()).toEqual({ still: false, colours: null, field: null });
    expect(inputs.frame()).toEqual(RESTING_FRAME);
  });

  it("patches state and tells React once per patch; the snapshot is stable between patches", () => {
    const inputs = createInputs();
    const heard = vi.fn();
    const stop = inputs.subscribe(heard);
    const before = inputs.state();
    expect(inputs.state()).toBe(before);
    inputs.patch({ still: true });
    expect(heard).toHaveBeenCalledTimes(1);
    expect(inputs.state()).toEqual({ still: true, colours: null, field: null });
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
});
