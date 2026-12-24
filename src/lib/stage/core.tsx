import { createRoot, extend, type ReconcilerRoot } from "@react-three/fiber";
import * as THREE from "three";
import { inputs } from "./inputs";
import type { FromStage, StageSize, ToStage } from "./protocol";
import { StageRoot } from "./StageRoot";
import { canMakeWebGL } from "./webgl";

/**
 * The renderer: three and R3F, drawing into the page's one canvas. This module
 * is the same whether it is loaded by the worker (stage.worker.ts, the normal
 * case) or by the page (where a worker cannot hold a canvas). It is the only
 * place a WebGL context is created.
 */

// createRoot does not register three's classes for JSX the way <Canvas> does.
extend(THREE as unknown as Parameters<typeof extend>[0]);

type Surface = OffscreenCanvas | HTMLCanvasElement;

const GL = { antialias: true, alpha: true, powerPreference: "high-performance" } as const;

let root: ReconcilerRoot<Surface> | null = null;

/**
 * Every configuration of the root, at the start and on each resize. R3F reads a
 * configuration without a frameloop as "always", and resets its clock when the
 * loop changes, so the loop is stated every time: "demand", and <Frames> in
 * StageRoot decides when frames are drawn.
 */
const fit = ({ width, height, dpr }: StageSize) => ({ size: { width, height, top: 0, left: 0 }, dpr, frameloop: "demand" as const });

export function handle(message: ToStage, reply: (message: FromStage) => void): void {
  switch (message.type) {
    case "init": {
      if (root) return;
      // No WebGL here (three throws as the renderer is made): say so, so nothing waits for a frame.
      const failed = () => reply({ type: "failed" });
      // Asked first, so three does not try (and log an error for each try) where no context can be made.
      if (!canMakeWebGL()) return failed();
      try {
        const created = createRoot<Surface>(message.canvas);
        root = created;
        created
          .configure({ ...fit(message), gl: GL })
          .then(() => created.render(<StageRoot reply={reply} />))
          .catch(failed);
      } catch {
        failed();
      }
      return;
    }
    case "resize":
      void root?.configure(fit(message));
      return;
    case "state":
      inputs.patch(message.patch);
      return;
    case "frame":
      inputs.setFrame(message.frame);
      return;
    case "boot":
      inputs.setBootFrame(message.frame);
      return;
  }
}
