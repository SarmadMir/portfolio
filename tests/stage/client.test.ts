import { describe, expect, it, vi } from "vitest";
import { createStageClient } from "@/lib/stage/client";
import { RESTING_FRAME } from "@/lib/stage/inputs";
import type { ToStage } from "@/lib/stage/protocol";

const colours = { far: "#111111", near: "#222222", live: "#333333" };
const field = { count: 0, view: new Float32Array(0), depth: new Float32Array(0), anchor: new Float32Array(0), group: new Float32Array(0), seed: new Float32Array(0) };

describe("the stage's client (the page's side of the renderer)", () => {
  it("is not wanted until something asks to be drawn", () => {
    const client = createStageClient();
    expect(client.snapshot()).toEqual({ wanted: false, ready: false });
    client.set({ still: true });
    expect(client.snapshot().wanted).toBe(false);
    client.set({ field, colours });
    expect(client.snapshot().wanted).toBe(true);
  });

  it("can be asked for outright, before there is anything to draw", () => {
    const client = createStageClient();
    client.want();
    expect(client.snapshot().wanted).toBe(true);
  });

  it("keeps what it was told and replays it, merged, to the renderer when it connects", () => {
    const client = createStageClient();
    client.set({ still: true });
    client.set({ field, colours });
    client.set({ still: false });
    client.frame({ ...RESTING_FRAME, scroll: 300 });
    client.frame({ ...RESTING_FRAME, scroll: 320 });

    const sent: ToStage[] = [];
    client.connect((message) => sent.push(message));
    expect(sent).toEqual([
      { type: "state", patch: { still: false, field, colours } },
      { type: "frame", frame: { ...RESTING_FRAME, scroll: 320 } },
    ]);

    // From then on it passes things straight through.
    client.set({ still: true });
    client.frame({ ...RESTING_FRAME, scroll: 340 });
    expect(sent.slice(2)).toEqual([
      { type: "state", patch: { still: true } },
      { type: "frame", frame: { ...RESTING_FRAME, scroll: 340 } },
    ]);
  });

  it("tells React when it is wanted and when the first frame has been drawn, and only on a change", () => {
    const client = createStageClient();
    const heard = vi.fn();
    client.subscribe(heard);
    const before = client.snapshot();
    client.want();
    client.want();
    expect(heard).toHaveBeenCalledTimes(1);
    expect(client.snapshot()).not.toBe(before);
    client.markReady();
    client.markReady();
    expect(heard).toHaveBeenCalledTimes(2);
    expect(client.snapshot()).toEqual({ wanted: true, ready: true });
  });
});
