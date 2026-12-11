import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { PerspectiveCamera } from "three";
import type { BootFrame, BootReport } from "@/lib/stage/protocol";
import { BootCube, type CubePalette } from "./cube-object";
import { createFaceTexture } from "./face-canvas";
import { FOV_DEG } from "./framing";

export interface BootSceneProps {
  /** The cube's colours, as the page read them from the theme. */
  palette: CubePalette;
  /** The cube for the frame about to be drawn, or null before the page has sent one. */
  read: () => BootFrame | null;
  /** The one way back out: "the chunk is here", "the face is built", "a frame is drawn". */
  report: (what: BootReport) => void;
}

/**
 * The boot's cube as a plain R3F scene: a camera, lights, 27 meshes and a
 * frame callback. It is a layer of the stage (lib/stage/StageRoot.tsx), so it
 * runs in a worker: it knows nothing of the DOM or the app's context. The page
 * owns the run and its time; each frame this draws the cube it was last sent.
 */
export default function BootScene({ palette, read, report }: BootSceneProps) {
  const cube = useMemo(() => new BootCube(palette, createFaceTexture(palette)), [palette]);
  useEffect(() => {
    report("chunk");
    report("texture");
    return () => cube.dispose();
  }, [cube, report]);

  return (
    <>
      <Lens />
      <color attach="background" args={[palette.ground]} />
      <Poser cube={cube} read={read} report={report} />
      <primitive object={cube.root} />
    </>
  );
}

/** Poses the cube for each frame the canvas draws, before it renders, and says so the first time. */
function Poser({ cube, read, report }: { cube: BootCube; read: () => BootFrame | null; report: (what: BootReport) => void }) {
  const drawn = useRef<BootCube | null>(null);
  useFrame(({ camera }) => {
    const frame = read();
    if (!frame) return;
    cube.draw(frame, camera);
    if (drawn.current === cube) return;
    drawn.current = cube;
    report("canvas");
  });
  return null;
}

function fit(lens: PerspectiveCamera, width: number, height: number): void {
  lens.aspect = height > 0 ? width / height : 1;
  lens.updateProjectionMatrix();
}

/** The boot's own 30 degree lens, made the stage's camera for as long as the cube is on it. */
function Lens() {
  const set = useThree((state) => state.set);
  const get = useThree((state) => state.get);
  const size = useThree((state) => state.size);
  const lens = useMemo(() => new PerspectiveCamera(FOV_DEG, 1, 0.01, 100), []);
  useLayoutEffect(() => {
    const previous = get().camera;
    set({ camera: lens });
    return () => set({ camera: previous });
  }, [get, set, lens]);
  // A camera swapped in is not fitted to the canvas until the next resize, so it is fitted here.
  useLayoutEffect(() => fit(lens, size.width, size.height), [lens, size.width, size.height]);
  return null;
}
