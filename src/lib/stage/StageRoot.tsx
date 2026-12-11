import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { FieldLayer } from "@/components/field/FieldLayer";
import { createFrameDriver } from "@/lib/three/frame-driver";
import type { RenderMode } from "@/lib/three/host-state";
import { inputs } from "./inputs";

const now = () => performance.now();
const setTimer = (run: () => void, delay: number) => setTimeout(run, delay);
const clearTimer = (timer: ReturnType<typeof setTimeout>) => clearTimeout(timer);

/**
 * Decides when the stage draws (see frame-driver.ts for why R3F's own
 * frameloop stays on "demand"). With motion it draws every frame; without, it
 * draws when the page tells it something moved.
 */
function Frames({ mode }: { mode: RenderMode }) {
  const invalidate = useThree((state) => state.invalidate);
  const clock = useThree((state) => state.clock);
  const driver = useMemo(() => createFrameDriver({ invalidate, clock, now, setTimer, clearTimer }), [invalidate, clock]);

  useEffect(() => {
    driver.setMode(mode);
  }, [driver, mode]);

  useFrame(() => driver.onFrame());

  useEffect(() => {
    const forget = inputs.onFrame(() => driver.request());
    return () => {
      forget();
      driver.dispose();
    };
  }, [driver]);

  return null;
}

/** Reports the first frame that has something in it. */
function FirstFrame({ onDrawn }: { onDrawn: () => void }) {
  const told = useRef(false);
  useFrame(() => {
    if (told.current) return;
    told.current = true;
    onDrawn();
  });
  return null;
}

/**
 * Everything the stage draws, as one R3F tree. It is rendered by core.tsx into
 * the page's only canvas, in a worker where the browser allows. Nothing in or
 * under this component may touch the DOM.
 */
export function StageRoot({ onReady }: { onReady: () => void }) {
  const state = useSyncExternalStore(inputs.subscribe, inputs.state, inputs.state);
  const drawing = state.field !== null && state.colours !== null;

  return (
    <>
      <Frames mode={state.still ? "demand" : "always"} />
      {state.field && state.colours ? <FieldLayer data={state.field} colours={state.colours} still={state.still} /> : null}
      {drawing ? <FirstFrame onDrawn={onReady} /> : null}
    </>
  );
}
