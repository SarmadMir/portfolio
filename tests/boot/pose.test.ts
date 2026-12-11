import { describe, expect, it } from "vitest";
import { MARK_APEX_M, MARK_APEX_S } from "@/lib/mark";
import { START_ROT, cameraPlan } from "@/components/boot/framing";
import { poseOf, type Easings } from "@/components/boot/pose";
import { fullStages, initialSequence, reducedStages, type SequenceConfig, type SequenceState } from "@/components/boot/timeline";

const times = { baseMs: 240, slowMs: 480, bootMs: 960 };
const full: SequenceConfig = { total: 12, turnMs: 240, stages: fullStages(times) };
const reduced: SequenceConfig = { total: 0, turnMs: 240, stages: reducedStages(times) };
const linear = (t: number) => t;
const easings: Easings = { standard: linear, spring: linear };
const plan = cameraPlan(1440 / 900);

const at = (phase: SequenceState["phase"], elapsed = 0, done = 12): SequenceState => ({ phase, done, turn: null, elapsed });
const pose = (state: SequenceState, config = full, ease = easings) => poseOf(state, config, ease, plan);

describe("while the cube solves", () => {
  const p = pose(initialSequence);

  it("sits at the three-quarter pose, far back, the mark flat as an S and carved on the face", () => {
    expect(p.rotX).toBe(START_ROT.x);
    expect(p.rotY).toBe(START_ROT.y);
    expect(p.camZ).toBe(plan.start);
    expect(p.apex).toBe(MARK_APEX_S);
    expect(p.markOnFace).toBe(true);
    expect(p.enter).toBe(0);
    expect(p.loaderShown).toBe(true);
  });

  it("holds the same through the hold", () => {
    expect(pose(at("hold", 100))).toEqual({ ...p, phase: "hold" });
  });
});

describe("the bend", () => {
  it("moves the apex from the S to the M on ease-spring, only the apex", () => {
    const start = pose(at("bend", 0));
    const mid = pose(at("bend", 240));
    const end = pose(at("bend", 480));
    expect(start.apex).toBe(MARK_APEX_S);
    expect(mid.apex).toBeCloseTo((MARK_APEX_S + MARK_APEX_M) / 2, 9);
    expect(end.apex).toBe(MARK_APEX_M);
    expect({ ...mid, apex: 0, phase: "x" }).toEqual({ ...start, apex: 0, phase: "x" });
  });

  it("follows an overshooting ease past the M and back", () => {
    const spring = (t: number) => (t < 0.5 ? t * 2.2 : 1.1 - (t - 0.5) * 0.2);
    const over = pose(at("bend", 240), full, { standard: linear, spring });
    expect(over.apex).toBeGreaterThan(MARK_APEX_M);
  });

  it("rests bent through the settle", () => {
    expect(pose(at("settle", 100)).apex).toBe(MARK_APEX_M);
  });
});

describe("squaring up", () => {
  it("turns the cube to the camera and closes the camera on the face, together, on ease-standard", () => {
    const half = pose(at("square", 480));
    expect(half.rotX).toBeCloseTo(START_ROT.x / 2, 9);
    expect(half.rotY).toBeCloseTo(START_ROT.y / 2, 9);
    expect(half.camZ).toBeCloseTo((plan.start + plan.squared) / 2, 9);
    const end = pose(at("square", 960));
    expect(end.rotX).toBeCloseTo(0, 9);
    expect(end.camZ).toBeCloseTo(plan.squared, 9);
    expect(end.markOnFace).toBe(true);
    expect(end.loaderShown).toBe(false);
  });

  it("uses the standard ease, not the spring", () => {
    const eased = pose(at("square", 480), full, { standard: (t) => t * t, spring: linear });
    expect(eased.rotY).toBeCloseTo(START_ROT.y * 0.75, 9);
  });
});

describe("the pass", () => {
  it("takes the mark off the face, closes the seams and the light, and goes into the face", () => {
    const start = pose(at("pass", 0));
    expect(start.markOnFace).toBe(false);
    expect(start.enter).toBe(0);
    expect(start.camZ).toBeCloseTo(plan.squared, 9);
    expect(start.rotX).toBe(0);
    expect(start.apex).toBe(MARK_APEX_M);

    const mid = pose(at("pass", 480));
    expect(mid.enter).toBeCloseTo(0.5, 9);
    expect(mid.camZ).toBeCloseTo((plan.squared + plan.entered) / 2, 9);
  });

  it("ends inside the face with the light gone", () => {
    for (const state of [at("pass", 960), at("landed", 0)]) {
      const end = pose(state);
      expect(end.enter).toBe(1);
      expect(end.camZ).toBeCloseTo(plan.entered, 9);
      expect(end.markOnFace).toBe(false);
    }
  });
});

describe("reduced motion", () => {
  const still: SequenceState = { phase: "solving", done: 0, turn: null, elapsed: 0 };

  it("shows the solved cube at the start pose with the mark already bent", () => {
    const p = pose(still, reduced);
    expect(p.apex).toBe(MARK_APEX_M);
    expect(p.markOnFace).toBe(true);
    expect(p.rotX).toBe(START_ROT.x);
    expect(p.camZ).toBe(plan.start);
    expect(p.fade).toBe(0);
    expect(p.loaderShown).toBe(true);
  });

  it("then cross-fades, the one fade, over its stage, without moving the camera", () => {
    const mid = pose(at("fade", 240, 0), reduced);
    expect(mid.fade).toBeCloseTo(0.5, 9);
    expect(mid.camZ).toBe(plan.start);
    expect(mid.enter).toBe(0);
    expect(pose(at("landed", 0, 0), reduced).fade).toBe(1);
  });
});
