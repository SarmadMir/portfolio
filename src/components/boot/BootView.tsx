"use client";

import { View } from "@react-three/drei";
import { useRef, type Ref } from "react";
import { useSharedCanvas } from "@/lib/three/CanvasHost";
import BootScene from "./BootScene";
import type { BootRun } from "./run";

/**
 * The DOM side's mount for the boot's scene: one <View> over the whole
 * viewport on the shared canvas, drawn every frame while the run animates.
 * The canvas host raises the canvas above the veil while data-boot is set.
 * This is the only file that knows about the host; BootScene does not.
 */
export default function BootView({ run }: { run: BootRun }) {
  const ref = useRef<HTMLElement>(null);
  useSharedCanvas(ref, "always");
  return (
    <View ref={ref as Ref<HTMLElement>} className="pointer-events-none fixed inset-0" data-boot-view aria-hidden>
      <BootScene run={run} />
    </View>
  );
}
