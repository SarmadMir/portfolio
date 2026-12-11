/**
 * The field as data: where every particle sits, how deep it is, and at which
 * scroll position it is exactly on its mark.
 *
 * The page travels down through the field. Each section owns a formation, and
 * a formation is assembled only while its section is aligned: scrolling moves
 * near particles further than far ones, so the shape shears apart and the next
 * one gathers. That shear is the transition between sections.
 *
 * Pure: no three, no DOM. The scene turns this into one points buffer.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A formation's alignment: the scroll at which it is assembled and, where it frames an element, that element's box then. */
interface Framed {
  anchor: number;
  rect: Rect;
}

export interface FieldLayout {
  /** The viewport, in CSS pixels. */
  width: number;
  height: number;
  /** The furthest the page scrolls. */
  maxScroll: number;
  /** The hero, and how far the page scrolls while it leaves (its height; one screen if not given). */
  hero: { anchor: number; exit?: number };
  /** About: an orbit around the render's frame. */
  orbit?: Framed;
  /** Work, wide frame only: lanes that move sideways with the windows. */
  lanes?: { anchor: number };
  /** Play: a shot's arc across the basketball stage. */
  arc?: Framed;
  /** Play: the chess board's grid, carried on past its edges. */
  lattice?: Framed;
  /** Contact: the field at rest. */
  rest: { anchor: number };
  /** Between sections: the scroll at which each gap is centred. The particles gather into the mark's seam there. */
  seams?: { anchor: number }[];
  /** The stretch of scroll during which the Work stage is pinned and the page does not move. */
  pin?: Pin;
  /** Blocks of reading text, where the page has them. The field keeps clear of these. */
  quiet?: Rect[];
}

export interface Pin {
  start: number;
  length: number;
}

export const GROUP = { scatter: 0, hero: 1, orbit: 2, lanes: 3, arc: 4, lattice: 5, rest: 6, seam: 7 } as const;

/** Design system: at most 12k points on the wide frame, 4k on the small one. */
export const FIELD_BUDGET = { wide: 12_000, small: 4_000 } as const;

export interface FieldData {
  count: number;
  /** x, y per particle: its place in the viewport when its formation is aligned. */
  view: Float32Array;
  /** 0 far to 1 near. Depth is lightness and the rate of parallax. */
  depth: Float32Array;
  /** The scroll position at which the particle is on its mark. */
  anchor: Float32Array;
  group: Float32Array;
  /** 0 to 1, for the idle breath's phase. */
  seed: Float32Array;
  /** QUIET_LIMIT blocks of reading text (x, y, width, height each), in the space the particles are anchored in. */
  quiet: Float32Array;
  /** The camera's pass through the hero: its particles are the ones at its anchor (see dolly). */
  hero: HeroPass;
}

export interface HeroPass {
  /** The scroll at which the hero is aligned; its particles are anchored here. */
  anchor: number;
  /** How far the page scrolls while the hero leaves: the camera's whole pass. */
  exit: number;
  /** Where the particles part from: the drift band's centre of mass, in the viewport. */
  vanish: { x: number; y: number };
}

/** Far particles follow the scroll at this share of its rate; near ones at the full rate. */
export const FAR_RATE = 0.55;

/** GLSL's smoothstep: 0 at or below `low`, 1 at or above `high`, eased between. */
const smoothstep = (low: number, high: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

/**
 * Where a particle is on screen, vertically, at a scroll position. The shader does the same sum.
 * Under reduced motion the field has no drift: every particle is carried at the page's own rate.
 */
export function screenY(particle: { y: number; depth: number; anchor: number }, scroll: number, { motion } = { motion: true }): number {
  const rate = motion ? FAR_RATE + (1 - FAR_RATE) * particle.depth : 1;
  return particle.y + (particle.anchor - scroll) * rate;
}

/**
 * Leaving the hero is a camera move, not a page scroll: the camera travels
 * forward into the hero's field and through it. Depth becomes distance from
 * the camera (the nearest particle 1, the farthest `far`), and the camera
 * covers the farthest by `through` of the hero's exit, so the nearest pass
 * first and the farthest last. A particle is drawn where perspective puts it:
 * its offset from the vanishing point grows as its distance shrinks. It is
 * whole until it nears the camera, then gone by `clip`; most leave past the
 * frame's edge before then.
 */
export const DOLLY = {
  near: 1,
  far: 3,
  through: 0.9,
  /** Distances, in the same units: gone at `clip`, whole from `fade` out. */
  clip: 0.1,
  fade: 0.3,
  /** The most a particle grows as it nears. */
  grow: 1.6,
} as const;

/** How far the camera is through the hero: 0 at rest, 1 once the hero's height has scrolled by. */
export function heroExit(scroll: number, hero: { anchor: number; exit: number }): number {
  return Math.min(1, Math.max(0, (scroll - hero.anchor) / Math.max(1, hero.exit)));
}

/** Where a hero particle is drawn at a point of the camera's pass, how large and how much of it. The shader does the same sum. */
export function dolly(particle: { x: number; y: number; depth: number }, vanish: { x: number; y: number }, progress: number) {
  const distance = DOLLY.far + (DOLLY.near - DOLLY.far) * particle.depth;
  const left = distance - ((DOLLY.far - DOLLY.clip) / DOLLY.through) * progress;
  const k = distance / Math.max(left, DOLLY.clip);
  return {
    x: vanish.x + (particle.x - vanish.x) * k,
    y: vanish.y + (particle.y - vanish.y) * k,
    scale: Math.min(DOLLY.grow, Math.sqrt(k)),
    alpha: smoothstep(DOLLY.clip, DOLLY.fade, left),
  };
}

/**
 * Scroll with the pinned stretch taken out. While the Work stage is pinned the
 * scroll goes on but the page stands still, so the field stands still too:
 * particles are anchored, and moved, in this content space.
 */
export function contentScroll(scroll: number, pin: Pin | undefined): number {
  if (!pin) return scroll;
  return scroll - Math.min(pin.length, Math.max(0, scroll - pin.start));
}

/** How many blocks of reading text the scene keeps clear at once. */
export const QUIET_LIMIT = 16;

/** A particle is gone within `gone` pixels of a block of text and whole again `back` pixels out. */
export const QUIET_EDGE = { gone: 4, back: 16 } as const;

/** Anything smaller is not text: a title docked out of sight is one pixel square. */
const LEAST_TEXT = 8;

/**
 * The page's blocks of reading text as the scene reads them: four numbers a
 * block, the largest QUIET_LIMIT of them, the unused slots empty and far away.
 * A block below the Work stage moves up by the pinned stretch, into the space
 * the particles are anchored in, so the two stay together down the page.
 */
export function quietZones(blocks: Rect[], pin: Pin | undefined): Float32Array {
  const zones = new Float32Array(QUIET_LIMIT * 4);
  for (let i = 0; i < QUIET_LIMIT; i += 1) zones.set([-1e6, -1e6, 0, 0], i * 4);
  blocks
    .filter((block) => block.w >= LEAST_TEXT && block.h >= LEAST_TEXT)
    .sort((a, b) => b.w * b.h - a.w * a.h)
    .slice(0, QUIET_LIMIT)
    .forEach((block, i) => zones.set([block.x, pin && block.y > pin.start ? block.y - pin.length : block.y, block.w, block.h], i * 4));
  return zones;
}

/** How much of a particle is drawn at a point on screen: 0 over reading text, 1 away from it. The shader does the same sum. */
export function quietAt(x: number, y: number, zones: Float32Array, scroll: number): number {
  let clear = 1;
  for (let i = 0; i < zones.length; i += 4) {
    const top = zones[i + 1] - scroll;
    const outside = Math.max(zones[i] - x, x - zones[i] - zones[i + 2], top - y, y - top - zones[i + 3]);
    clear = Math.min(clear, smoothstep(QUIET_EDGE.gone, QUIET_EDGE.back, outside));
  }
  return clear;
}

/**
 * The mark's seam, stretched across the viewport: level at mid-height, with the
 * M's chevron dropping at the centre on the mark's own slope (33 across for 20 down).
 */
export function seamY(x: number, width: number, height: number): number {
  const drop = Math.min(48, Math.max(22, width * 0.03));
  const reach = (drop * 33) / 20;
  const off = Math.abs(x - width / 2);
  return height / 2 + (off >= reach ? 0 : drop * (1 - off / reach));
}

/** The mockups' generator (a Lehmer sequence), so the hero's field is the one that was drawn. */
function sequence(seed: number) {
  let state = seed;
  const next = () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
  const gauss = () => {
    let u = 0;
    while (u === 0) u = next();
    const v = next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2832 * v);
  };
  return { next, gauss };
}

interface Particle {
  x: number;
  y: number;
  depth: number;
  anchor: number;
  group: number;
}

const inside = (x: number, y: number, [x0, y0, x1, y1]: readonly number[]) => x > x0 && x < x1 && y > y0 && y < y1;

/** Hero, wide frame: the 1440 by 900 mockup's dots, scaled to the viewport. */
function heroWide(layout: FieldLayout, out: Particle[]) {
  const { next, gauss } = sequence(7);
  const [sx, sy] = [layout.width / 1440, layout.height / 900];
  // The name's block, the bar and the theme control stay clear.
  const avoid = [
    [40, 300, 740, 640],
    [420, 8, 1020, 84],
    [1320, 16, 1400, 80],
  ];
  const place = (x: number, y: number, depth: number, group: number) => {
    if (x < 2 || x > 1438 || y < 2 || y > 898) return;
    if (avoid.some((zone) => inside(x, y, zone))) return;
    out.push({ x: x * sx, y: y * sy, depth, anchor: layout.hero.anchor, group });
  };
  for (let i = 0; i < 70; i += 1) place(8 + next() * 1424, 8 + next() * 884, next(), GROUP.scatter);
  // The drift band: rising left to right through the right half, thickest in its middle.
  for (let i = 0; i < 190; i += 1) {
    const t = next();
    const spread = gauss() * 70 * (0.5 + 0.5 * Math.sin(t * 3.1));
    const depth = Math.pow(next(), 0.7);
    place(560 + 880 * t + spread * 0.63, 860 - 720 * t + spread * 0.77, depth, GROUP.hero);
  }
}

/** Hero, small frame: the 375 by 812 mockup's lighter build. */
function heroSmall(layout: FieldLayout, out: Particle[]) {
  const { next, gauss } = sequence(9);
  const [sx, sy] = [layout.width / 375, layout.height / 812];
  const place = (x: number, y: number, depth: number, group: number) => {
    if (x < 2 || x > 373 || y < 2 || y > 810) return;
    if ((y > 300 && y < 600) || y > 730) return; // the text, and the bottom bar
    out.push({ x: x * sx, y: y * sy, depth, anchor: layout.hero.anchor, group });
  };
  for (let i = 0; i < 34; i += 1) place(next() * 375, next() * 812, next(), GROUP.scatter);
  for (let i = 0; i < 80; i += 1) {
    const t = next();
    const spread = gauss() * 34;
    place(375 * t + spread * 0.8, 300 - 220 * t + spread * 0.6, Math.pow(next(), 0.7), GROUP.hero);
  }
}

export function buildField(layout: FieldLayout): FieldData {
  const wide = layout.width >= 768;
  const particles: Particle[] = [];
  (wide ? heroWide : heroSmall)(layout, particles);

  const { next, gauss } = sequence(wide ? 23 : 29);
  const { width, height, maxScroll } = layout;
  const depth = () => Math.pow(next(), 0.7);

  // Loose particles all the way down, as sparse as the hero's: the field between formations.
  const perScreen = wide ? 70 : 34;
  const loose = Math.round((perScreen * maxScroll) / height);
  for (let i = 0; i < loose; i += 1) {
    // Aligned somewhere below the hero, so none of them lands on the name.
    const anchor = Math.min(maxScroll, height * 0.8 + next() * Math.max(0, maxScroll - height * 0.8));
    particles.push({ x: next() * width, y: next() * height, depth: next(), anchor, group: GROUP.scatter });
  }

  if (layout.orbit) {
    // A tilted ellipse just outside the frame: the part behind the stone is hidden, the rest reads as an orbit.
    const { anchor, rect } = layout.orbit;
    const [cx, cy] = [rect.x + rect.w / 2, rect.y + rect.h / 2];
    const [rx, ry] = [rect.w * 0.575, rect.h * (wide ? 0.6 : 0.78)];
    const tilt = -0.3;
    const count = wide ? 420 : 160;
    for (let i = 0; i < count; i += 1) {
      const angle = next() * 6.2832;
      const thickness = 1 + gauss() * 0.035;
      const [ex, ey] = [Math.cos(angle) * rx * thickness, Math.sin(angle) * ry * thickness];
      particles.push({
        x: cx + ex * Math.cos(tilt) - ey * Math.sin(tilt),
        y: cy + ex * Math.sin(tilt) + ey * Math.cos(tilt),
        depth: depth(),
        anchor,
        group: GROUP.orbit,
      });
    }
  }

  if (layout.lanes && wide) {
    // Runs in the stage's gutters, three screens long: the windows' travel pulls them sideways.
    const rows = [28, 52, 76, height - 44, height - 20];
    for (let i = 0; i < 300; i += 1) {
      const row = rows[Math.floor(next() * rows.length)];
      particles.push({ x: next() * width * 3, y: row + gauss() * 3, depth: depth(), anchor: layout.lanes.anchor, group: GROUP.lanes });
    }
  }

  if (layout.arc) {
    // One shot: up from the left of the stage, over its middle, down to the hoop on the right.
    const { anchor, rect } = layout.arc;
    const count = wide ? 150 : 70;
    for (let i = 0; i < count; i += 1) {
      const t = -0.12 + next() * 1.2;
      const rise = 4 * t * (1 - t); // 0 at the ends, 1 at the middle
      particles.push({
        x: rect.x + rect.w * t + gauss() * 4,
        y: rect.y + rect.h * (0.95 - 1.2 * rise) + gauss() * 4,
        depth: depth(),
        anchor,
        group: GROUP.arc,
      });
    }
  }

  if (layout.lattice) {
    // The board's cell centres, two cells out on every side. Nothing behind the board itself.
    const { anchor, rect } = layout.lattice;
    const cell = rect.w / 8;
    for (let row = -2; row < 10; row += 1) {
      for (let column = -2; column < 10; column += 1) {
        if (row >= 0 && row < 8 && column >= 0 && column < 8) continue;
        const x = rect.x + (column + 0.5) * cell + gauss() * cell * 0.02;
        const y = rect.y + (row + 0.5) * cell + gauss() * cell * 0.02;
        if (x > rect.x && x < rect.x + rect.w && y > rect.y && y < rect.y + rect.h) continue;
        particles.push({ x, y, depth: depth(), anchor, group: GROUP.lattice });
      }
    }
  }

  // Contact: a low horizon, and the field is at rest.
  const resting = wide ? 160 : 60;
  for (let i = 0; i < resting; i += 1) {
    particles.push({
      x: next() * width,
      y: height * (0.86 + Math.abs(gauss()) * 0.04) - Math.abs(gauss()) * height * 0.05,
      depth: depth(),
      anchor: layout.rest.anchor,
      group: GROUP.rest,
    });
  }

  // Between sections the field draws the mark's seam once across the page, then lets it go.
  if (layout.seams) {
    const line = sequence(47);
    const perSeam = wide ? 220 : 90;
    for (const seam of layout.seams) {
      for (let i = 0; i < perSeam; i += 1) {
        const x = line.next() * width;
        const stray = Math.max(-2.5, Math.min(2.5, line.gauss()));
        particles.push({ x, y: seamY(x, width, height) + stray, depth: Math.pow(line.next(), 0.7), anchor: seam.anchor, group: GROUP.seam });
      }
    }
  }

  // The camera parts the hero's particles from the drift band's centre of mass.
  const band = particles.filter((particle) => particle.group === GROUP.hero && particle.anchor === layout.hero.anchor);
  const vanish = band.length
    ? { x: band.reduce((sum, particle) => sum + particle.x, 0) / band.length, y: band.reduce((sum, particle) => sum + particle.y, 0) / band.length }
    : { x: width / 2, y: height / 2 };

  const count = Math.min(particles.length, wide ? FIELD_BUDGET.wide : FIELD_BUDGET.small);
  const data: FieldData = {
    count,
    view: new Float32Array(count * 2),
    depth: new Float32Array(count),
    anchor: new Float32Array(count),
    group: new Float32Array(count),
    seed: new Float32Array(count),
    quiet: quietZones(layout.quiet ?? [], layout.pin),
    hero: {
      anchor: contentScroll(Math.min(maxScroll, Math.max(0, layout.hero.anchor)), layout.pin),
      exit: layout.hero.exit ?? height,
      vanish,
    },
  };
  const phase = sequence(101);
  for (let i = 0; i < count; i += 1) {
    const particle = particles[i];
    data.view[i * 2] = particle.x;
    data.view[i * 2 + 1] = particle.y;
    data.depth[i] = Math.min(1, Math.max(0, particle.depth));
    data.anchor[i] = contentScroll(Math.min(maxScroll, Math.max(0, particle.anchor)), layout.pin);
    data.group[i] = particle.group;
    data.seed[i] = phase.next();
  }
  return data;
}
