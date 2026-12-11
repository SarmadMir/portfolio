import { describe, expect, it } from "vitest";
import { FACE_Z, FOV_DEG, START_ROT, cameraPlan, faceRect, fill, fitDistance } from "@/components/boot/framing";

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
    for (const aspect of [2.4, 1440 / 900, 1, 768 / 1024, 390 / 844, 375 / 812, 0.3]) {
      const plan = cameraPlan(aspect);
      expect(plan.start).toBeCloseTo(fitDistance(5.4, fill(0.46, aspect), aspect), 9);
      expect(plan.squared).toBeCloseTo(FACE_Z + fitDistance(3, fill(0.62, aspect), aspect), 9);
      expect(plan.entered).toBeCloseTo(FACE_Z + 0.9 / Math.max(1, aspect) / (2 * TAN), 9);
      expect(plan.start).toBeGreaterThan(plan.squared);
      expect(plan.squared).toBeGreaterThan(plan.entered);
    }
  });

  it("keeps the prototype's shares wherever the screen is not much taller than wide: 46% of the short side solving, 62% squared", () => {
    for (const aspect of [2.4, 1920 / 1080, 1440 / 900, 1, 768 / 1024, 0.625]) {
      expect(fill(0.46, aspect)).toBeCloseTo(0.46, 9);
      expect(fill(0.62, aspect)).toBeCloseTo(0.62, 9);
    }
  });

  it("on a phone held upright, keeps the share of the long side the cube has as composed at 1440 by 900", () => {
    for (const [width, height] of [[375, 812], [390, 844], [360, 780]]) {
      const aspect = width / height;
      for (const share of [0.46, 0.62]) {
        // Long side as composed: share × 900 of 1440.
        expect((fill(share, aspect) * width) / height).toBeCloseTo((share * 900) / 1440, 9);
      }
    }
  });

  it("grows without a jump as the screen narrows, and never past 0.9 of the short side", () => {
    let last = fill(0.62, 1);
    for (let aspect = 1; aspect >= 0.2; aspect -= 0.005) {
      const next = fill(0.62, aspect);
      expect(next).toBeGreaterThanOrEqual(last);
      expect(next - last).toBeLessThan(0.02);
      expect(next).toBeLessThanOrEqual(0.9);
      last = next;
    }
    expect(last).toBe(0.9);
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

  it("fits the width on a portrait screen, at the share the plan gives it", () => {
    for (const [width, height] of [[768, 1024], [375, 812]]) {
      const aspect = width / height;
      const rect = faceRect(aspect, cameraPlan(aspect).squared, width, height);
      expect(rect.w / width).toBeCloseTo(fill(0.62, aspect), 6);
      expect(rect.x + rect.w / 2).toBeCloseTo(width / 2, 6);
    }
    // On a phone the squared face spans most of the width: 84% at 375.
    expect(faceRect(375 / 812, cameraPlan(375 / 812).squared, 375, 812).w / 375).toBeCloseTo(0.839, 3);
  });
});
