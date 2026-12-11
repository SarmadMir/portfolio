"use client";

import { CubeLab } from "./CubeLab";

/**
 * Lab: the boot. The harness for the same <Boot> the site mounts: Replay, a
 * theme toggle, and a slider that drives the load by hand. Not part of the site.
 */
export default function CubeSlot() {
  return <CubeLab title={<h1 className="font-display text-title-3 text-ink">Cube</h1>} />;
}
