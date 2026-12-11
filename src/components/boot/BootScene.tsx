import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo } from "react";
import { PerspectiveCamera } from "three";
import { BootCube } from "./cube-object";
import { createFaceTexture } from "./face-canvas";
import { FOV_DEG } from "./framing";
import type { BootRun } from "./run";

/**
 * The boot's cube as a plain R3F scene: a camera, lights, 27 meshes and a
 * frame callback. It knows nothing of the DOM, the canvas host or the app's
 * context, so it can run on the main thread's shared canvas (BootView.tsx
 * wraps it) or in a worker unchanged.
 *
 * Everything arrives through `run`, one plain store object: the rig the
 * driver advances (read here every frame), the palette (hex strings the DOM
 * side read from the theme), and `run.mark`, the one way back out ("the
 * texture is built", "the canvas has drawn"), which the host can turn into
 * a message.
 */
export default function BootScene({ run }: { run: BootRun }) {
  const cube = useMemo(() => new BootCube(run.palette, createFaceTexture(run.palette)), [run]);
  useEffect(() => {
    run.mark("texture");
    return () => cube.dispose();
  }, [run, cube]);

  return (
    <>
      <Lens />
      <color attach="background" args={[run.palette.ground]} />
      <Poser run={run} cube={cube} />
      <primitive object={cube.root} />
    </>
  );
}

/** Poses the cube for each frame the canvas draws, before the view renders. */
function Poser({ run, cube }: { run: BootRun; cube: BootCube }) {
  useFrame(({ camera }) => {
    cube.draw(run.rig, camera);
    run.mark("canvas");
  });
  return null;
}

/** The boot's own 30 degree lens, made the scene's camera (the view's, when it is in a view). */
function Lens() {
  const set = useThree((state) => state.set);
  const get = useThree((state) => state.get);
  const lens = useMemo(() => new PerspectiveCamera(FOV_DEG, 1, 0.01, 100), []);
  useLayoutEffect(() => {
    const previous = get().camera;
    set({ camera: lens });
    return () => set({ camera: previous });
  }, [get, set, lens]);
  return null;
}
