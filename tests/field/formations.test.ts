import { describe, expect, it } from "vitest";
import { FIELD_BUDGET, GROUP, buildField, screenY, type FieldLayout } from "@/components/field/formations";

const wide: FieldLayout = {
  width: 1440,
  height: 900,
  maxScroll: 6000,
  hero: { anchor: 0 },
  orbit: { anchor: 1000, rect: { x: 64, y: 70, w: 720, h: 760 } },
  lanes: { anchor: 2800 },
  arc: { anchor: 4000, rect: { x: 700, y: 200, w: 676, h: 380 } },
  lattice: { anchor: 4900, rect: { x: 800, y: 170, w: 560, h: 560 } },
  rest: { anchor: 6000 },
};
const small: FieldLayout = { ...wide, width: 375, height: 812, orbit: { anchor: 900, rect: { x: 16, y: 246, w: 343, h: 320 } }, lanes: undefined };

function particles(layout: FieldLayout) {
  const field = buildField(layout);
  return Array.from({ length: field.count }, (_, i) => ({
    x: field.view[i * 2],
    y: field.view[i * 2 + 1],
    depth: field.depth[i],
    anchor: field.anchor[i],
    group: field.group[i],
  }));
}

describe("the field", () => {
  it("stays inside the design system's budget: 12k points wide, 4k small", () => {
    expect(buildField(wide).count).toBeLessThanOrEqual(FIELD_BUDGET.wide);
    expect(buildField(small).count).toBeLessThanOrEqual(FIELD_BUDGET.small);
    expect(buildField(wide).count).toBeGreaterThan(800);
  });

  it("is the same field on every load", () => {
    expect(buildField(wide).view).toEqual(buildField(wide).view);
  });

  it("keeps every particle's depth in 0 to 1 and its alignment inside the page", () => {
    for (const p of particles(wide)) {
      expect(p.depth).toBeGreaterThanOrEqual(0);
      expect(p.depth).toBeLessThanOrEqual(1);
      expect(p.anchor).toBeGreaterThanOrEqual(0);
      expect(p.anchor).toBeLessThanOrEqual(wide.maxScroll);
    }
  });
});

describe("the hero's formation", () => {
  const hero = particles(wide).filter((p) => p.anchor === 0);

  it("is the mockup's field: about 200 dots at 1440 by 900", () => {
    expect(hero.length).toBeGreaterThan(150);
    expect(hero.length).toBeLessThan(261);
  });

  it("leaves the name, the bar and the theme control clear", () => {
    const zones = [
      [40, 300, 740, 640],
      [420, 8, 1020, 84],
      [1320, 16, 1400, 80],
    ];
    for (const p of hero) {
      for (const [x0, y0, x1, y1] of zones) {
        expect(p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1, `${p.x},${p.y}`).toBe(false);
      }
    }
  });

  it("has a drift band that rises left to right through the right half", () => {
    const band = hero.filter((p) => p.group === GROUP.hero);
    expect(band.length).toBeGreaterThan(100);
    const meanX = band.reduce((t, p) => t + p.x, 0) / band.length;
    expect(meanX).toBeGreaterThan(720);
    // Rising to the right: x and y move in opposite directions on screen.
    const meanY = band.reduce((t, p) => t + p.y, 0) / band.length;
    const covariance = band.reduce((t, p) => t + (p.x - meanX) * (p.y - meanY), 0);
    expect(covariance).toBeLessThan(0);
  });

  it("scales to the small frame with its own band, clear of the text and the bottom bar", () => {
    const heroSmall = particles(small).filter((p) => p.anchor === 0);
    expect(heroSmall.length).toBeGreaterThan(30);
    for (const p of heroSmall) {
      expect(p.y > 300 && p.y < 600, `${p.y}`).toBe(false);
      expect(p.y).toBeLessThanOrEqual(730);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(375);
    }
  });
});

describe("the other formations", () => {
  it("orbit: a ring around the render's frame, never a disc inside it", () => {
    const ring = particles(wide).filter((p) => p.group === GROUP.orbit);
    expect(ring.length).toBeGreaterThan(200);
    const { x, y, w, h } = wide.orbit!.rect;
    const [cx, cy] = [x + w / 2, y + h / 2];
    let outside = 0;
    for (const p of ring) {
      expect(p.anchor).toBe(1000);
      if (p.x < x || p.x > x + w || p.y < y || p.y > y + h) outside += 1;
      // No particle sits near the centre of the frame.
      expect(Math.hypot((p.x - cx) / w, (p.y - cy) / h)).toBeGreaterThan(0.3);
    }
    expect(outside / ring.length).toBeGreaterThan(0.35);
  });

  it("lanes: thin horizontal runs, wider than the screen so the Work travel has somewhere to go", () => {
    const lanes = particles(wide).filter((p) => p.group === GROUP.lanes);
    expect(lanes.length).toBeGreaterThan(100);
    expect(Math.max(...lanes.map((p) => p.x))).toBeGreaterThan(1440 * 1.5);
    const rows = new Set(lanes.map((p) => Math.round(p.y / 24)));
    expect(rows.size).toBeLessThanOrEqual(12);
    expect(particles(small).filter((p) => p.group === GROUP.lanes)).toHaveLength(0);
  });

  it("arc: one parabola across its stage, highest in the middle", () => {
    const arc = particles(wide).filter((p) => p.group === GROUP.arc);
    expect(arc.length).toBeGreaterThan(60);
    const { x, w } = wide.arc!.rect;
    const third = (from: number, to: number) => arc.filter((p) => p.x >= x + w * from && p.x < x + w * to);
    const mean = (list: typeof arc) => list.reduce((t, p) => t + p.y, 0) / list.length;
    expect(mean(third(0.35, 0.65))).toBeLessThan(mean(third(0, 0.2)));
    expect(mean(third(0.35, 0.65))).toBeLessThan(mean(third(0.85, 1.05)));
  });

  it("lattice: the board's grid carried on past its edges, with nothing behind the board", () => {
    const lattice = particles(wide).filter((p) => p.group === GROUP.lattice);
    expect(lattice.length).toBeGreaterThan(60);
    const { x, y, w, h } = wide.lattice!.rect;
    const cell = w / 8;
    for (const p of lattice) {
      expect(p.x > x && p.x < x + w && p.y > y && p.y < y + h, `${p.x},${p.y}`).toBe(false);
      // On the cell-centre lattice, within a small jitter.
      const offX = Math.abs((((p.x - x) / cell - 0.5) % 1) + 1) % 1;
      const offY = Math.abs((((p.y - y) / cell - 0.5) % 1) + 1) % 1;
      expect(Math.min(offX, 1 - offX)).toBeLessThan(0.12);
      expect(Math.min(offY, 1 - offY)).toBeLessThan(0.12);
    }
  });

  it("rest: a low, sparse horizon where the page ends", () => {
    const rest = particles(wide).filter((p) => p.group === GROUP.rest);
    expect(rest.length).toBeGreaterThan(40);
    for (const p of rest) {
      expect(p.anchor).toBe(wide.maxScroll);
      expect(p.y).toBeGreaterThan(900 * 0.6);
    }
  });

  it("skips a formation whose section is not on the page", () => {
    const bare = particles({ ...wide, orbit: undefined, arc: undefined, lattice: undefined, lanes: undefined });
    for (const group of [GROUP.orbit, GROUP.arc, GROUP.lattice, GROUP.lanes]) {
      expect(bare.filter((p) => p.group === group)).toHaveLength(0);
    }
  });
});

describe("parallax", () => {
  it("puts a particle exactly on its mark when its section is aligned", () => {
    expect(screenY({ y: 400, depth: 0.2, anchor: 1000 }, 1000)).toBe(400);
    expect(screenY({ y: 400, depth: 0.9, anchor: 1000 }, 1000)).toBe(400);
  });

  it("moves near particles further than far ones, so a formation shears apart as the page scrolls on", () => {
    const far = screenY({ y: 400, depth: 0, anchor: 1000 }, 1300);
    const near = screenY({ y: 400, depth: 1, anchor: 1000 }, 1300);
    expect(near).toBe(100);
    expect(far).toBeGreaterThan(near);
    expect(far).toBeLessThan(400);
  });
});
