import { describe, expect, it } from "vitest";
import {
  DOLLY,
  FIELD_BUDGET,
  GROUP,
  QUIET_LIMIT,
  buildField,
  contentScroll,
  dolly,
  heroExit,
  quietAt,
  quietZones,
  screenY,
  seamY,
  type FieldLayout,
} from "@/components/field/formations";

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

  it("under reduced motion has no drift: every particle is carried with the page at the page's own rate", () => {
    for (const depth of [0, 0.4, 1]) {
      expect(screenY({ y: 400, depth, anchor: 1000 }, 1300, { motion: false })).toBe(100);
      expect(screenY({ y: 400, depth, anchor: 1000 }, 1000, { motion: false })).toBe(400);
    }
  });
});

describe("seams", () => {
  const seamed: FieldLayout = { ...wide, seams: [{ anchor: 600 }, { anchor: 2400 }] };

  it("seamY is the mark's seam stretched across the viewport: level, with one chevron at the centre", () => {
    const y = (x: number) => seamY(x, 1440, 900);
    expect(y(0)).toBe(450);
    expect(y(1440)).toBe(450);
    expect(y(400)).toBe(450);
    // The chevron drops below the line, deepest at the centre, and is the mark's own slope (33 across for 20 down).
    expect(y(720)).toBeGreaterThan(450 + 20);
    expect(y(720) - 450).toBeLessThanOrEqual(64);
    expect(y(700)).toBeLessThan(y(720));
    expect(y(700)).toBeCloseTo(y(740), 6);
    const drop = y(720) - 450;
    const reach = (drop * 33) / 20;
    expect(y(720 - reach - 1)).toBe(450);
    expect(y(720 - reach / 2) - 450).toBeCloseTo(drop / 2, 4);
  });

  it("gathers a line of particles on every seam, each exactly on the line when its seam is centred", () => {
    const all = particles(seamed).filter((p) => p.group === GROUP.seam);
    for (const anchor of [600, 2400]) {
      const line = all.filter((p) => p.anchor === anchor);
      expect(line.length).toBeGreaterThanOrEqual(180);
      for (const p of line) {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(1440);
        expect(Math.abs(screenY(p, anchor) - seamY(p.x, 1440, 900))).toBeLessThanOrEqual(3);
      }
      // Spread across the whole width, not bunched.
      const columns = new Set(line.map((p) => Math.floor(p.x / 144)));
      expect(columns.size).toBe(10);
    }
  });

  it("is lighter on the small frame and absent when the page reports no seams", () => {
    const light = particles({ ...small, seams: [{ anchor: 600 }] }).filter((p) => p.group === GROUP.seam);
    expect(light.length).toBeGreaterThanOrEqual(60);
    expect(light.length).toBeLessThan(140);
    expect(particles(wide).filter((p) => p.group === GROUP.seam)).toHaveLength(0);
  });
});

describe("the Work pin", () => {
  const pin = { start: 2800, length: 800 };

  it("contentScroll takes the pinned stretch out of the scroll: the page is not moving there", () => {
    expect(contentScroll(1000, undefined)).toBe(1000);
    expect(contentScroll(1000, pin)).toBe(1000);
    expect(contentScroll(2800, pin)).toBe(2800);
    expect(contentScroll(3200, pin)).toBe(2800);
    expect(contentScroll(3600, pin)).toBe(2800);
    expect(contentScroll(4000, pin)).toBe(3200);
  });

  it("anchors every particle in content space, so nothing drifts while the stage is pinned", () => {
    const pinned: FieldLayout = { ...wide, pin };
    const lanes = particles(pinned).filter((p) => p.group === GROUP.lanes);
    expect(lanes.length).toBeGreaterThan(0);
    for (const p of lanes) {
      const before = screenY(p, contentScroll(2800, pin));
      const during = screenY(p, contentScroll(3300, pin));
      expect(during).toBe(before);
    }
    // A formation below the pin is still on its mark when its section is aligned.
    const arc = particles(pinned).filter((p) => p.group === GROUP.arc);
    const plain = particles(wide).filter((p) => p.group === GROUP.arc);
    expect(arc.length).toBe(plain.length);
    arc.forEach((p, i) => expect(screenY(p, contentScroll(4000, pin))).toBeCloseTo(plain[i].y, 4));
    // And the page's last alignment is the end of the content, not of the scroll.
    const rest = particles(pinned).filter((p) => p.group === GROUP.rest);
    expect(new Set(rest.map((p) => p.anchor))).toEqual(new Set([6000 - 800]));
  });
});

describe("quiet zones: the field keeps clear of reading text", () => {
  const text = { x: 16, y: 1400, w: 343, h: 160 };

  it("carries each block of text to the scene, where the page has it", () => {
    const field = buildField({ ...small, quiet: [text] });
    expect(field.quiet).toHaveLength(QUIET_LIMIT * 4);
    expect([...field.quiet.slice(0, 4)]).toEqual([16, 1400, 343, 160]);
  });

  it("leaves the unused slots empty and far away, so a page with no text clears nothing", () => {
    const zones = buildField(small).quiet;
    expect(zones).toHaveLength(QUIET_LIMIT * 4);
    for (let i = 0; i < zones.length; i += 4) expect([zones[i + 2], zones[i + 3]]).toEqual([0, 0]);
    for (const [x, y] of [[0, 0], [187, 406], [375, 812]]) expect(quietAt(x, y, zones, 0)).toBe(1);
  });

  it("moves a block below the Work stage up by the pinned stretch, as the particles are", () => {
    const zones = quietZones([text, { ...text, y: 4000 }], { start: 2800, length: 800 });
    expect(zones[1]).toBe(1400);
    expect(zones[5]).toBe(3200);
  });

  it("keeps the largest blocks when the page has more than the scene has room for", () => {
    const many = Array.from({ length: QUIET_LIMIT + 3 }, (_, i) => ({ x: 0, y: i * 300, w: 100 + i * 10, h: 100 }));
    const zones = quietZones(many, undefined);
    const widths = Array.from({ length: QUIET_LIMIT }, (_, i) => zones[i * 4 + 2]);
    expect(Math.min(...widths)).toBe(130);
    expect(Math.max(...widths)).toBe(100 + (QUIET_LIMIT + 2) * 10);
  });

  it("ignores a box too small to be text: a title docked out of sight is one pixel square", () => {
    const zones = quietZones([{ x: 64, y: 2800, w: 1, h: 1 }, text], undefined);
    expect([...zones.slice(0, 4)]).toEqual([16, 1400, 343, 160]);
    expect(zones[6]).toBe(0);
  });

  it("quietAt: nothing inside a block or within 4px of it, everything from 16px out", () => {
    const zones = quietZones([text], undefined);
    // At scroll 1000 the block is on screen from y 400 to 560, x 16 to 359.
    expect(quietAt(100, 480, zones, 1000)).toBe(0);
    expect(quietAt(100, 397, zones, 1000)).toBe(0);
    expect(quietAt(100, 563, zones, 1000)).toBe(0);
    expect(quietAt(100, 384, zones, 1000)).toBe(1);
    expect(quietAt(100, 576, zones, 1000)).toBe(1);
    const fading = quietAt(100, 390, zones, 1000);
    expect(fading).toBeGreaterThan(0);
    expect(fading).toBeLessThan(1);
    // Sideways too: 8px left of the block.
    expect(quietAt(8, 480, zones, 1000)).toBeGreaterThan(0);
    expect(quietAt(8, 480, zones, 1000)).toBeLessThan(1);
    // And the block moves with the page: somewhere else, the same point is clear.
    expect(quietAt(100, 480, zones, 0)).toBe(1);
  });
});

describe("leaving the hero: the camera passes through its field", () => {
  const vanish = { x: 1000, y: 500 };
  const near = { x: 1300, y: 260, depth: 1 };
  const far = { x: 1300, y: 260, depth: 0 };
  const away = (p: { x: number; y: number }) => Math.hypot(p.x - vanish.x, p.y - vanish.y);
  const start = away(near);

  it("heroExit: 0 at rest, 1 once the hero's height has scrolled by, and held there", () => {
    const hero = { anchor: 0, exit: 900 };
    expect(heroExit(0, hero)).toBe(0);
    expect(heroExit(-40, hero)).toBe(0);
    expect(heroExit(450, hero)).toBe(0.5);
    expect(heroExit(900, hero)).toBe(1);
    expect(heroExit(4000, hero)).toBe(1);
  });

  it("carries the pass to the scene: the hero's anchor, its height, and a vanishing point at the band's centre of mass", () => {
    const field = buildField({ ...wide, hero: { anchor: 0, exit: 960 } });
    expect(field.hero.anchor).toBe(0);
    expect(field.hero.exit).toBe(960);
    const band = particles(wide).filter((p) => p.anchor === 0 && p.group === GROUP.hero);
    const mean = (pick: (p: (typeof band)[number]) => number) => band.reduce((t, p) => t + pick(p), 0) / band.length;
    expect(field.hero.vanish.x).toBeCloseTo(mean((p) => p.x), 3);
    expect(field.hero.vanish.y).toBeCloseTo(mean((p) => p.y), 3);
    // Without a measured height the hero is one screen tall.
    expect(buildField(wide).hero.exit).toBe(wide.height);
  });

  it("at rest every particle is on its mark, whole and its own size", () => {
    for (const depth of [0, 0.4, 1]) {
      expect(dolly({ ...near, depth }, vanish, 0)).toEqual({ x: near.x, y: near.y, scale: 1, alpha: 1 });
    }
  });

  it("particles part away from the vanishing point along the line from it, further at every step", () => {
    let last = start;
    for (let step = 1; step <= 20; step += 1) {
      const at = dolly({ ...near, depth: 0.5 }, vanish, step / 40);
      // Still on the ray from the vanishing point through its mark.
      const cross = (at.x - vanish.x) * (near.y - vanish.y) - (at.y - vanish.y) * (near.x - vanish.x);
      expect(Math.abs(cross) / (start * away(at))).toBeLessThan(1e-9);
      expect(away(at)).toBeGreaterThan(last);
      last = away(at);
    }
  });

  it("is depth, not a zoom: near particles part fast while far ones barely move", () => {
    const early = 0.12;
    expect(away(dolly(near, vanish, early)) / start).toBeGreaterThan(1.5);
    expect(away(dolly(far, vanish, early)) / start).toBeLessThan(1.2);
    // And at every point of the pass, nearer is further out.
    for (const progress of [0.05, 0.1, 0.2]) {
      const spread = [0, 0.25, 0.5, 0.75, 1].map((depth) => away(dolly({ ...near, depth }, vanish, progress)));
      for (let i = 1; i < spread.length; i += 1) expect(spread[i]).toBeGreaterThan(spread[i - 1]);
    }
  });

  it("passes every particle before the hero has gone: the nearest first, the farthest last", () => {
    const gone = (depth: number) => {
      for (let step = 0; step <= 1000; step += 1) if (dolly({ ...near, depth }, vanish, step / 1000).alpha === 0) return step / 1000;
      return Infinity;
    };
    expect(gone(1)).toBeLessThan(0.35);
    // One step of the search past `through`: at exactly `through` it is a float's width from gone.
    expect(gone(0)).toBeLessThanOrEqual(DOLLY.through + 0.001);
    expect(gone(0)).toBeGreaterThan(0.8);
    expect(gone(0.5)).toBeGreaterThan(gone(1));
    expect(gone(0)).toBeGreaterThan(gone(0.5));
    // Whole until it nears the camera, so the field thins out at the edges rather than fading at large.
    expect(dolly(far, vanish, 0.5).alpha).toBe(1);
    expect(dolly(near, vanish, 0.1).alpha).toBe(1);
  });

  it("grows a particle a little as it nears, never more than the bound", () => {
    let last = 1;
    for (let step = 0; step <= 40; step += 1) {
      const { scale } = dolly(near, vanish, step / 40);
      expect(scale).toBeGreaterThanOrEqual(last);
      expect(scale).toBeLessThanOrEqual(DOLLY.grow);
      last = scale;
    }
    expect(last).toBe(DOLLY.grow);
  });

  it("is scrubbed by the scroll: the same scroll puts every particle in the same place, either way", () => {
    const hero = { anchor: 0, exit: 900 };
    const there = [0, 220, 540, 880].map((scroll) => dolly(near, vanish, heroExit(scroll, hero)));
    const back = [880, 540, 220, 0].map((scroll) => dolly(near, vanish, heroExit(scroll, hero))).reverse();
    expect(back).toEqual(there);
    expect(back[0]).toEqual({ x: near.x, y: near.y, scale: 1, alpha: 1 });
  });
});
