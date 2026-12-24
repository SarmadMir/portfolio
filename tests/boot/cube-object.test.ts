import { AmbientLight, DirectionalLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Texture } from "three";
import { describe, expect, it, vi } from "vitest";
import { rawRgb, LEGACY_LIGHT_SCALE } from "@/components/boot/colour";
import { BootCube, type CubePalette } from "@/components/boot/cube-object";
import { START_ROT, cameraPlan } from "@/components/boot/framing";
import { KEY_DIRECTION, LIGHT_LEVELS } from "@/components/boot/lighting";
import { applyMove, SCRAMBLE_LENGTH } from "@/components/boot/model";
import { advanceRig, createRig } from "@/components/boot/rig";

const palette: CubePalette = {
  ground: "#141619",
  stone: "#2a2d33",
  seam: "#0b0c0e",
  groove: "#121417",
  hi: "#31353c",
  sh: "#08090b",
};
const linear = (t: number) => t;
const tokens = { fastMs: 120, baseMs: 240, slowMs: 480, bootMs: 960, standard: linear, spring: linear };
const aspect = 1440 / 900;

function make() {
  const repaint = vi.fn();
  const cube = new BootCube(palette, { texture: new Texture(), repaint });
  const rig = createRig({ seed: 7, motion: "full", tokens, aspect });
  const camera = new PerspectiveCamera(30, aspect, 0.01, 100);
  return { cube, repaint, rig, camera };
}

const meshes = (cube: BootCube) => cube.root.getObjectByName("cubies")!.children as Mesh[];
const lights = (cube: BootCube) => ({
  ambient: cube.root.children.find((child) => child instanceof AmbientLight) as AmbientLight,
  key: cube.root.children.find((child) => child instanceof DirectionalLight) as DirectionalLight,
});

describe("the cube", () => {
  it("is 27 cubies of 0.96, one mesh each, six materials each", () => {
    const { cube } = make();
    const all = meshes(cube);
    expect(all).toHaveLength(27);
    for (const mesh of all) {
      expect(Array.isArray(mesh.material) && mesh.material).toHaveLength(6);
      mesh.geometry.computeBoundingBox();
      expect(mesh.geometry.boundingBox!.max.x).toBeCloseTo(0.48, 6);
    }
  });

  it("shows stone on outward faces (roughness 1), the seam on inward ones, the carved face on the front", () => {
    const { cube } = make();
    for (const mesh of meshes(cube)) {
      const [x, y, z] = mesh.position.toArray();
      const materials = mesh.material as (MeshStandardMaterial | MeshBasicMaterial)[];
      const kind = (index: number) => (materials[index] instanceof MeshBasicMaterial ? "seam" : (materials[index] as MeshStandardMaterial).map ? "mark" : "stone");
      // +x, -x, +y, -y, +z, -z
      expect(kind(0)).toBe(x === 1 ? "stone" : "seam");
      expect(kind(1)).toBe(x === -1 ? "stone" : "seam");
      expect(kind(2)).toBe(y === 1 ? "stone" : "seam");
      expect(kind(3)).toBe(y === -1 ? "stone" : "seam");
      expect(kind(4)).toBe(z === 1 ? "mark" : "seam");
      expect(kind(5)).toBe(z === -1 ? "stone" : "seam");
    }
    const stone = (meshes(cube)[0].material as MeshStandardMaterial[]).find((m) => m instanceof MeshStandardMaterial && !m.map)!;
    expect(stone.roughness).toBe(1);
    expect(stone.metalness).toBe(0);
  });

  it("feeds its materials the raw colour numbers and skips tone mapping", () => {
    const { cube } = make();
    const materials = meshes(cube)[26].material as (MeshStandardMaterial | MeshBasicMaterial)[]; // x=1, y=1, z=1
    const stone = materials[0] as MeshStandardMaterial;
    expect([stone.color.r, stone.color.g, stone.color.b]).toEqual(rawRgb(palette.stone));
    const seam = materials[1] as MeshBasicMaterial;
    expect([seam.color.r, seam.color.g, seam.color.b]).toEqual(rawRgb(palette.seam));
    for (const material of materials) expect(material.toneMapped).toBe(false);
  });

  it("maps each front cubie to its own cell of the face, inset 2% for the seam", () => {
    const { cube } = make();
    const front = meshes(cube).find((mesh) => mesh.position.x === -1 && mesh.position.y === 1 && mesh.position.z === 1)!;
    const uv = front.geometry.attributes.uv;
    const at = (vertex: number) => [uv.getX(vertex), uv.getY(vertex)];
    // Top-left cell: column 0, row 0.
    expect(at(16)[0]).toBeCloseTo(0.02 / 3, 6);
    expect(at(17)[0]).toBeCloseTo(0.98 / 3, 6);
    expect(at(16)[1]).toBeCloseTo(1 - 0.02 / 3, 6);
    expect(at(18)[1]).toBeCloseTo(1 - 0.98 / 3, 6);
    const centre = meshes(cube).find((mesh) => mesh.position.x === 0 && mesh.position.y === 0 && mesh.position.z === 1)!;
    expect(centre.geometry.attributes.uv.getX(16)).toBeCloseTo((1 + 0.02) / 3, 6);
    expect(centre.geometry.attributes.uv.getY(16)).toBeCloseTo(1 - (1 + 0.02) / 3, 6);
  });

  it("lights it with white light: an ambient and one key on the carved face, at the theme's levels, scaled for 0.182", () => {
    const { cube } = make();
    const { ambient, key } = lights(cube);
    expect(ambient.color.getHex()).toBe(0xffffff);
    expect(key.color.getHex()).toBe(0xffffff);
    expect(ambient.intensity).toBeCloseTo(LIGHT_LEVELS.dark.ambient * LEGACY_LIGHT_SCALE, 9);
    expect(key.intensity).toBeCloseTo(LIGHT_LEVELS.dark.key * LEGACY_LIGHT_SCALE, 9);
    // A directional light aims at the origin: only the direction it stands in counts.
    const direction = key.position.clone().normalize().toArray();
    direction.forEach((value, axis) => expect(value).toBeCloseTo(KEY_DIRECTION[axis], 9));
    expect(key.target.position.toArray()).toEqual([0, 0, 0]);

    // On limestone, the light theme's levels.
    const limestone = lights(new BootCube({ ...palette, ground: "#ebe7e0", stone: "#d6d1c8" }, { texture: new Texture(), repaint: vi.fn() }));
    expect(limestone.key.intensity).toBeCloseTo(LIGHT_LEVELS.light.key * LEGACY_LIGHT_SCALE, 9);
    expect(limestone.ambient.intensity).toBeCloseTo(LIGHT_LEVELS.light.ambient * LEGACY_LIGHT_SCALE, 9);
  });
});

describe("drawing a frame", () => {
  it("places the cubies where the model says, and swings the layer in flight", () => {
    const { cube, rig, camera } = make();
    advanceRig(rig, 120, 100, aspect); // half of the first turn on a linear ease
    cube.draw(rig, camera);
    const turning = rig.turn!;
    expect(turning.angle).not.toBe(0);
    let flying = 0;
    for (const [index, cubie] of rig.cubies.entries()) {
      const translation = meshes(cube)[index].matrix.elements.slice(12, 15);
      if (cubie.position[turning.move.axis] === turning.move.layer) {
        flying += 1;
        // Its distance from the turning axis is unchanged by the swing.
        const radius = (v: readonly number[]) => Math.hypot(...v.filter((_, axis) => axis !== turning.move.axis));
        expect(radius(translation)).toBeCloseTo(radius(cubie.position), 9);
      } else {
        expect(translation).toEqual([...cubie.position]);
      }
    }
    expect(flying).toBe(9);
  });

  it("follows a landed turn: the cubies are the model's after it", () => {
    const { cube, rig, camera } = make();
    advanceRig(rig, 240, 100, aspect);
    cube.draw(rig, camera);
    const expected = applyMove(createRigStart(), rig.solution[0]);
    rig.cubies.forEach((cubie, index) => expect(cubie.position).toEqual(expected[index].position));
    rig.cubies.forEach((cubie, index) => expect(meshes(cube)[index].matrix.elements.slice(12, 15)).toEqual([...cubie.position]));
  });

  it("turns the group to the pose and puts the camera on z", () => {
    const { cube, rig, camera } = make();
    cube.draw(rig, camera);
    const group = cube.root.getObjectByName("cubies")!;
    expect([group.rotation.x, group.rotation.y]).toEqual([START_ROT.x, START_ROT.y]);
    expect(camera.position.toArray()).toEqual([0, 0, cameraPlan(aspect).start]);
  });

  it("repaints the face only when the apex or the mark's presence changes", () => {
    const { cube, repaint, rig, camera } = make();
    cube.draw(rig, camera);
    cube.draw(rig, camera);
    expect(repaint).toHaveBeenCalledTimes(1);
    expect(repaint).toHaveBeenLastCalledWith(50, true);
    advanceRig(rig, 240 * SCRAMBLE_LENGTH + 240 + 240, 100, aspect); // into the bend
    cube.draw(rig, camera);
    expect(repaint).toHaveBeenCalledTimes(2);
    expect(repaint.mock.calls[1][0]).toBeGreaterThan(50);
  });

  it("at the end of the pass the key and ambient are off, the seams and the emissive are the ground", () => {
    const { cube, repaint, rig, camera } = make();
    advanceRig(rig, 240 * SCRAMBLE_LENGTH + 240 + 480 + 480 + 960 + 960, 100, aspect);
    cube.draw(rig, camera);
    expect(rig.pose.enter).toBe(1);
    const { ambient, key } = lights(cube);
    expect(ambient.intensity).toBe(0);
    expect(key.intensity).toBe(0);
    const ground = rawRgb(palette.ground);
    const centre = meshes(cube).find((mesh) => mesh.position.x === 0 && mesh.position.y === 0 && mesh.position.z === 1)!;
    const materials = centre.material as (MeshStandardMaterial | MeshBasicMaterial)[];
    const seam = materials[0] as MeshBasicMaterial;
    expect([seam.color.r, seam.color.g, seam.color.b].map((v) => +v.toFixed(9))).toEqual(ground.map((v) => +v.toFixed(9)));
    for (const index of [1, 2, 3]) {
      const m = materials[index] as MeshBasicMaterial;
      expect([m.color.r, m.color.g, m.color.b].map((v) => +v.toFixed(9))).toEqual(ground.map((v) => +v.toFixed(9)));
    }
    const mark = materials[4] as MeshStandardMaterial;
    expect([mark.emissive.r, mark.emissive.g, mark.emissive.b].map((v) => +v.toFixed(9))).toEqual(ground.map((v) => +v.toFixed(9)));
    // And the mark has left the face.
    expect(repaint).toHaveBeenLastCalledWith(70, false);
  });

  it("closes the seams to stone over the first half of the pass, then stone and seam to the ground", () => {
    const { cube, rig, camera } = make();
    const toPass = 240 * SCRAMBLE_LENGTH + 240 + 480 + 480 + 960;
    advanceRig(rig, toPass + 480, 100, aspect); // halfway through the pass: enter 0.5 on a linear ease
    cube.draw(rig, camera);
    const centre = meshes(cube).find((mesh) => mesh.position.x === 0 && mesh.position.y === 0 && mesh.position.z === 1)!;
    const seam = (centre.material as MeshBasicMaterial[])[0];
    // seam -> stone completes at the half (ts = 1), then t = 0.5 of the way to the ground.
    const stone = rawRgb(palette.stone);
    const ground = rawRgb(palette.ground);
    expect(seam.color.r).toBeCloseTo(stone[0] + (ground[0] - stone[0]) * 0.5, 6);
    const { ambient } = lights(cube);
    expect(ambient.intensity).toBeCloseTo(LIGHT_LEVELS.dark.ambient * LEGACY_LIGHT_SCALE * 0.5, 9);
  });
});

function createRigStart() {
  return createRig({ seed: 7, motion: "full", tokens, aspect }).cubies;
}
