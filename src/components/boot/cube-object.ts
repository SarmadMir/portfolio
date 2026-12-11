import {
  AmbientLight,
  BoxGeometry,
  Color,
  DirectionalLight,
  Group,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Camera,
  type Texture,
} from "three";
import { LEGACY_LIGHT_SCALE, setRaw, stripOutputEncoding } from "./colour";
import { KEY_DIRECTION, lightLevels, type LightLevels } from "./lighting";
import type { Rig } from "./rig";
import { cubieMatrix } from "./transforms";

/** The colours the cube is made of, as the theme's CSS variables give them (hex). */
export interface CubePalette {
  ground: string;
  stone: string;
  seam: string;
  groove: string;
  hi: string;
  sh: string;
}

/** The front face's canvas texture and the way to redraw it. */
export interface FaceTexture {
  texture: Texture;
  repaint(apex: number, showMark: boolean): void;
}

/** A cubie is 0.96 across at unit spacing: the 0.04 between cubies is the seam. */
const CUBIE_EDGE = 0.96;
/** Each front cubie maps its own cell of the face, inset by this share of the cell. */
const CELL_INSET = 0.02;
/** How far out the key stands along its direction. A directional light uses only the direction. */
const KEY_DISTANCE = 7;

/**
 * Every colour goes through the shader as the raw numbers the prototype used,
 * and the output step that would encode them is removed (see colour.ts). The
 * cache key keeps these programs apart from any other standard material.
 */
function raw<T extends Material>(material: T): T {
  material.toneMapped = false;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = stripOutputEncoding(shader.fragmentShader);
  };
  material.customProgramCacheKey = () => "boot-raw";
  return material;
}

/**
 * The boot cube as three objects: 27 cubies, one ambient and one key light.
 * Built once per run; draw() poses it for a frame. The scene never reads the
 * rig through React: it calls draw() from its frame callback.
 */
export class BootCube {
  /** The cube's group (named "cubies"), the ambient and the key. Added to a scene by the caller. */
  readonly root = new Group();
  private readonly cubeGroup = new Group();
  private readonly meshes: Mesh[] = [];
  private readonly stoneMaterial: MeshStandardMaterial;
  private readonly seamMaterial: MeshBasicMaterial;
  private readonly markMaterial: MeshStandardMaterial;
  private readonly levels: LightLevels;
  private readonly ambient: AmbientLight;
  private readonly key: DirectionalLight;
  private readonly stone = setRaw(new Color(), "#000");
  private readonly seam = setRaw(new Color(), "#000");
  private readonly ground = setRaw(new Color(), "#000");
  private readonly black = new Color(0, 0, 0);
  private readonly face: FaceTexture;
  private painted = "";

  constructor(palette: CubePalette, face: FaceTexture) {
    this.face = face;
    this.levels = lightLevels(palette.ground);
    this.ambient = new AmbientLight(0xffffff, this.levels.ambient * LEGACY_LIGHT_SCALE);
    this.key = new DirectionalLight(0xffffff, this.levels.key * LEGACY_LIGHT_SCALE);
    setRaw(this.stone, palette.stone);
    setRaw(this.seam, palette.seam);
    setRaw(this.ground, palette.ground);

    this.stoneMaterial = raw(new MeshStandardMaterial({ roughness: 1, metalness: 0 }));
    setRaw(this.stoneMaterial.color, palette.stone);
    this.seamMaterial = raw(new MeshBasicMaterial());
    setRaw(this.seamMaterial.color, palette.seam);
    this.markMaterial = raw(new MeshStandardMaterial({ map: face.texture, roughness: 1, metalness: 0 }));

    this.cubeGroup.name = "cubies";
    // x, then y, then z: the order of createCube(), so meshes line up with the rig's cubies.
    for (let x = -1; x <= 1; x += 1) {
      for (let y = -1; y <= 1; y += 1) {
        for (let z = -1; z <= 1; z += 1) {
          const geometry = new BoxGeometry(CUBIE_EDGE, CUBIE_EDGE, CUBIE_EDGE);
          if (z === 1) {
            const column = x + 1;
            const row = 1 - y;
            const u0 = (column + CELL_INSET) / 3;
            const u1 = (column + 1 - CELL_INSET) / 3;
            const top = 1 - (row + CELL_INSET) / 3;
            const bottom = 1 - (row + 1 - CELL_INSET) / 3;
            const uv = geometry.attributes.uv;
            // The +z face is the fifth side: vertices 16 to 19.
            uv.setXY(16, u0, top);
            uv.setXY(17, u1, top);
            uv.setXY(18, u0, bottom);
            uv.setXY(19, u1, bottom);
            uv.needsUpdate = true;
          }
          // +x, -x, +y, -y, +z, -z: stone where the face is outward, the seam where it is inside.
          const materials: Material[] = [
            x === 1 ? this.stoneMaterial : this.seamMaterial,
            x === -1 ? this.stoneMaterial : this.seamMaterial,
            y === 1 ? this.stoneMaterial : this.seamMaterial,
            y === -1 ? this.stoneMaterial : this.seamMaterial,
            z === 1 ? this.markMaterial : this.seamMaterial,
            z === -1 ? this.stoneMaterial : this.seamMaterial,
          ];
          const mesh = new Mesh(geometry, materials);
          mesh.position.set(x, y, z);
          mesh.matrixAutoUpdate = false;
          this.cubeGroup.add(mesh);
          this.meshes.push(mesh);
        }
      }
    }

    this.key.position.set(KEY_DIRECTION[0] * KEY_DISTANCE, KEY_DIRECTION[1] * KEY_DISTANCE, KEY_DIRECTION[2] * KEY_DISTANCE);
    this.root.add(this.ambient, this.key, this.cubeGroup);
  }

  /** Poses the cube, the light and the camera for one frame of the rig. */
  draw(rig: Pick<Rig, "cubies" | "turn" | "pose">, camera: Camera): void {
    const { pose, turn, cubies } = rig;

    for (let i = 0; i < this.meshes.length; i += 1) {
      const mesh = this.meshes[i];
      mesh.matrix.fromArray(cubieMatrix(cubies[i], turn, 1));
      mesh.matrixWorldNeedsUpdate = true;
    }
    this.cubeGroup.rotation.set(pose.rotX, pose.rotY, 0);

    const paint = `${pose.apex}|${pose.markOnFace}`;
    if (paint !== this.painted) {
      this.painted = paint;
      this.face.repaint(pose.apex, pose.markOnFace);
    }

    // The pass: the seams close to stone over the first half, then stone and seam to the ground;
    // the light falls off and the stone's emissive rises to the ground, so the last frame is the ground.
    const t = pose.enter;
    const seamToStone = Math.min(1, t * 2);
    this.seamMaterial.color.copy(this.seam).lerp(this.stone, seamToStone).lerp(this.ground, t);
    this.ambient.intensity = this.levels.ambient * LEGACY_LIGHT_SCALE * (1 - t);
    this.key.intensity = this.levels.key * LEGACY_LIGHT_SCALE * (1 - t);
    this.stoneMaterial.emissive.copy(this.black).lerp(this.ground, t);
    this.markMaterial.emissive.copy(this.black).lerp(this.ground, t);

    camera.position.set(0, 0, pose.camZ);
    camera.rotation.set(0, 0, 0);
  }

  dispose(): void {
    for (const mesh of this.meshes) mesh.geometry.dispose();
    this.stoneMaterial.dispose();
    this.seamMaterial.dispose();
    this.markMaterial.dispose();
    this.face.texture.dispose();
  }
}
