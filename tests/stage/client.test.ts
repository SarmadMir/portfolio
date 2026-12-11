import { describe, expect, it, vi } from "vitest";
import { createStageClient } from "@/lib/stage/client";
import { RESTING_FRAME } from "@/lib/stage/inputs";
import { createRig } from "@/components/boot/rig";
import type { BootFrame, ToStage } from "@/lib/stage/protocol";

const tokens = { fastMs: 120, baseMs: 240, slowMs: 480, bootMs: 960, standard: (t: number) => t, spring: (t: number) => t };
const frameOf = (seed: number): BootFrame => {
  const rig = createRig({ seed, motion: "full", tokens, aspect: 1.6 });
  return { cubies: rig.cubies, turn: rig.turn, pose: rig.pose };
};
const [first, second] = [frameOf(1), frameOf(2)];
const palette = { ground: "#111111", stone: "#222222", seam: "#333333", groove: "#444444", hi: "#555555", sh: "#666666" };

const colours = { far: "#111111", near: "#222222", live: "#333333" };
const field = { count: 0, view: new Float32Array(0), depth: new Float32Array(0), anchor: new Float32Array(0), group: new Float32Array(0), seed: new Float32Array(0), quiet: new Float32Array(0), hero: { anchor: 0, exit: 1, vanish: { x: 0, y: 0 } } };

describe("the stage's client (the page's side of the renderer)", () => {
  it("is not wanted until something asks to be drawn", () => {
    const client = createStageClient();
    expect(client.snapshot()).toEqual({ wanted: false, ready: false, failed: false });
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
    client.hear({ type: "ready" });
    client.hear({ type: "ready" });
    expect(heard).toHaveBeenCalledTimes(2);
    expect(client.snapshot()).toEqual({ wanted: true, ready: true, failed: false });
  });

  it("is wanted as soon as a boot is to be drawn, before there is a field", () => {
    const client = createStageClient();
    client.set({ boot: { palette } });
    expect(client.snapshot().wanted).toBe(true);
  });

  it("replays the boot's latest cube to a renderer that connects during the boot, and passes later ones through", () => {
    const client = createStageClient();
    client.set({ boot: { palette } });
    client.boot(first);
    client.boot(second);

    const sent: ToStage[] = [];
    client.connect((message) => sent.push(message));
    expect(sent).toEqual([
      { type: "state", patch: { boot: { palette } } },
      { type: "boot", frame: second },
    ]);
    client.boot(first);
    expect(sent.at(-1)).toEqual({ type: "boot", frame: first });
  });

  it("does not replay a cube once its boot has ended", () => {
    const client = createStageClient();
    client.set({ boot: { palette } });
    client.boot(first);
    client.set({ boot: null });

    const sent: ToStage[] = [];
    client.connect((message) => sent.push(message));
    expect(sent).toEqual([{ type: "state", patch: { boot: null } }]);
  });

  it("passes on what the renderer reports about the boot, until the listener leaves", () => {
    const client = createStageClient();
    const heard = vi.fn();
    const stop = client.onBoot(heard);
    client.hear({ type: "boot", milestone: "texture" });
    expect(heard).toHaveBeenCalledWith("texture");
    stop();
    client.hear({ type: "boot", milestone: "canvas" });
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("tells React when the renderer could not start, once, so nothing waits for a frame that will not come", () => {
    const client = createStageClient();
    const heard = vi.fn();
    client.subscribe(heard);
    expect(client.snapshot().failed).toBe(false);
    client.set({ boot: { palette } });
    client.hear({ type: "failed" });
    client.hear({ type: "failed" });
    expect(heard).toHaveBeenCalledTimes(2);
    expect(client.snapshot()).toEqual({ wanted: true, ready: false, failed: true });
  });
});
