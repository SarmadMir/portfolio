import { describe, expect, it } from "vitest";
import { FACE_Z, FOV_DEG, START_ROT, cameraPlan, faceRect, fitDistance } from "@/components/boot/framing";

const TAN = Math.tan((FOV_DEG * Math.PI) / 360);

describe("the camera", () => {
  it("is a 30 degree lens", () => {
    expect(FOV_DEG).toBe(30);
  });

  it("fits a size to a share of the short side: the prototype's fit-distance", () => {
    // Landscape: the height is the short side. 5.4 units at 46% of it.
    expect(fitDistance(5.4, 0.46, 1440 / 900)).toBeCloseTo(5.4 / (0.46 * 2 * TAN), 9);
    // Portrait: the width is, so the camera stands further back.
    expect(fitDistance(5.4, 0.46, 375 / 812)).toBeCloseTo(5.4 / (0.46 * 2 * TAN * (375 / 812)), 9);
    expect(fitDistance(5.4, 0.46, 375 / 812)).toBeGreaterThan(fitDistance(5.4, 0.46, 1));
  });

  it("starts at the three-quarter pose the prototype uses", () => {
    expect(START_ROT).toEqual({ x: 0.42, y: -0.62 });
  });
});

describe("the camera plan", () => {
  it("closes in: start, then squared to the face, then inside the face", () => {
    for (const aspect of [1440 / 900, 768 / 1024, 375 / 812]) {
      const plan = cameraPlan(aspect);
      expect(plan.start).toBeCloseTo(fitDistance(5.4, 0.46, aspect), 9);
      expect(plan.squared).toBeCloseTo(FACE_Z + fitDistance(3, 0.62, aspect), 9);
      expect(plan.entered).toBeCloseTo(FACE_Z + 0.9 / Math.max(1, aspect) / (2 * TAN), 9);
      expect(plan.start).toBeGreaterThan(plan.squared);
      expect(plan.squared).toBeGreaterThan(plan.entered);
    }
  });

  it("ends inside the middle cubie's face: no more than 0.9 units are in view on either side", () => {
    for (const aspect of [1440 / 900, 375 / 812, 2]) {
      const distance = cameraPlan(aspect).entered - FACE_Z;
      expect(2 * TAN * distance).toBeLessThanOrEqual(0.9 + 1e-9);
      expect(2 * TAN * distance * aspect).toBeLessThanOrEqual(0.9 + 1e-9);
    }
  });
});

describe("the face on the screen", () => {
  it("is centred, square, and as large as the share it was fitted to", () => {
    const [width, height] = [1440, 900];
    const aspect = width / height;
    const rect = faceRect(aspect, cameraPlan(aspect).squared, width, height);
    expect(rect.w).toBeCloseTo(rect.h, 6);
    expect(rect.x + rect.w / 2).toBeCloseTo(width / 2, 6);
    expect(rect.y + rect.h / 2).toBeCloseTo(height / 2, 6);
    expect(rect.h / height).toBeCloseTo(0.62, 6);
  });

  it("fits the width on a portrait screen", () => {
    const [width, height] = [375, 812];
    const aspect = width / height;
    const rect = faceRect(aspect, cameraPlan(aspect).squared, width, height);
    expect(rect.w / width).toBeCloseTo(0.62, 6);
  });
});
