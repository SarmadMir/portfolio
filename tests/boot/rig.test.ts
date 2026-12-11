import { describe, expect, it } from "vitest";
import { MARK_APEX_M } from "@/lib/mark";
import type { MotionTokens } from "@/lib/motion/motion-tokens";
import { cameraPlan } from "@/components/boot/framing";
import { isSolved } from "@/components/boot/model";
import { advanceRig, createRig, skipRig } from "@/components/boot/rig";

const linear = (t: number) => t;
const tokens: MotionTokens = { fastMs: 120, baseMs: 240, slowMs: 480, bootMs: 960, standard: linear, spring: linear };
const aspect = 1440 / 900;
const make = (motion: "full" | "reduced" = "full") => createRig({ seed: 7, motion, tokens, aspect });

describe("the rig, full motion", () => {
  it("starts scrambled, twelve turns from solved, idle", () => {
    const rig = make();
    expect(rig.solution).toHaveLength(12);
    expect(isSolved(rig.cubies)).toBe(false);
    expect(rig.turn).toBeNull();
    expect(advanceRig(rig, 16, 0, aspect)).toBe(false);
  });

  it("takes its durations from the tokens", () => {
    const { config } = make();
    expect(config.total).toBe(12);
    expect(config.turnMs).toBe(240);
    expect(config.stages.map((stage) => [stage.name, stage.ms])).toEqual([
      ["hold", 240],
      ["bend", 480],
      ["settle", 480],
      ["square", 960],
      ["pass", 960],
    ]);
  });

  it("turns the layer in flight by the eased share of a quarter turn, in the move's direction", () => {
    const rig = make();
    expect(advanceRig(rig, 120, 100, aspect)).toBe(true);
    expect(rig.turn?.move).toEqual(rig.solution[0]);
    expect(rig.turn?.angle).toBeCloseTo((rig.solution[0].turns * Math.PI) / 4, 6);
  });

  it("applies each turn to the cubies as it lands, and is solved after the twelfth", () => {
    const rig = make();
    const before = rig.cubies;
    advanceRig(rig, 240, 100, aspect);
    expect(rig.sequence.done).toBe(1);
    expect(rig.cubies).not.toBe(before);
    advanceRig(rig, 240 * 11, 100, aspect);
    expect(isSolved(rig.cubies)).toBe(true);
    expect(rig.turn).toBeNull();
  });

  it("undoes turns when the value falls back", () => {
    const rig = make();
    const scrambled = rig.cubies;
    advanceRig(rig, 240 * 3, 50, aspect);
    advanceRig(rig, 240 * 3, 0, aspect);
    expect(rig.sequence.done).toBe(0);
    expect(rig.cubies.map((cubie) => cubie.position)).toEqual(scrambled.map((cubie) => cubie.position));
  });

  it("runs the whole sequence to the landing in 12 turns plus 240 + 480 + 480 + 960 + 960 ms", () => {
    const rig = make();
    const total = 240 * 12 + 240 + 480 + 480 + 960 + 960;
    expect(advanceRig(rig, total - 1, 100, aspect)).toBe(true);
    expect(rig.sequence.phase).toBe("pass");
    expect(advanceRig(rig, 1, 100, aspect)).toBe(false);
    expect(rig.sequence.phase).toBe("landed");
    expect(rig.pose.enter).toBe(1);
  });

  it("stalls with the load: no progress, no turn, however long it waits", () => {
    const rig = make();
    advanceRig(rig, 240 * 4, 34, aspect); // four turns released
    expect(rig.sequence.done).toBe(4);
    expect(advanceRig(rig, 10_000, 34, aspect)).toBe(false);
    expect(rig.sequence.done).toBe(4);
  });

  it("follows the viewport: the camera plan is read from the aspect on every frame", () => {
    const rig = make();
    advanceRig(rig, 16, 0, aspect);
    expect(rig.pose.camZ).toBeCloseTo(cameraPlan(aspect).start, 9);
    advanceRig(rig, 16, 0, 375 / 812);
    expect(rig.pose.camZ).toBeCloseTo(cameraPlan(375 / 812).start, 9);
  });
});

describe("the rig, reduced motion", () => {
  it("starts solved with nothing to turn, the mark already bent", () => {
    const rig = make("reduced");
    expect(rig.solution).toHaveLength(0);
    expect(isSolved(rig.cubies)).toBe(true);
    expect(rig.pose.apex).toBe(MARK_APEX_M);
    expect(advanceRig(rig, 1000, 60, aspect)).toBe(false);
    expect(rig.sequence.phase).toBe("solving");
  });

  it("cross-fades once the value reaches 100, then lands", () => {
    const rig = make("reduced");
    expect(advanceRig(rig, 240, 100, aspect)).toBe(true);
    expect(rig.sequence.phase).toBe("fade");
    expect(rig.pose.fade).toBeCloseTo(0.5, 6);
    expect(rig.pose.camZ).toBe(cameraPlan(aspect).start);
    expect(advanceRig(rig, 240, 100, aspect)).toBe(false);
    expect(rig.sequence.phase).toBe("landed");
    expect(rig.pose.fade).toBe(1);
  });
});

describe("a skip", () => {
  it("lands on the end state from anywhere: solved, entered, nothing in flight", () => {
    for (const motion of ["full", "reduced"] as const) {
      const rig = make(motion);
      advanceRig(rig, 700, 60, aspect);
      skipRig(rig, aspect);
      expect(rig.sequence.phase).toBe("landed");
      expect(isSolved(rig.cubies)).toBe(true);
      expect(rig.turn).toBeNull();
      expect(rig.pose.phase).toBe("landed");
      if (motion === "full") expect(rig.pose.enter).toBe(1);
      else expect(rig.pose.fade).toBe(1);
    }
  });
});
