import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { BufferAttribute, BufferGeometry } from "three";
import { inputs } from "@/lib/stage/inputs";
import type { StageColours } from "@/lib/stage/protocol";
import { createFieldMaterial } from "./field-material";
import type { FieldData } from "./formations";

/** What the frame's values ease towards between frames: the pointer's presence and the reveal. */
const eased = { presence: 0, reveal: 0 };

/**
 * The field on the stage: one points buffer, one draw call, the whole viewport.
 * It runs wherever the stage runs, so it touches no DOM: the page's scroll,
 * pointer and reveal arrive in the stage's frame.
 */
export function FieldLayer({ data, colours, still }: { data: FieldData; colours: StageColours; still: boolean }) {
  const invalidate = useThree((state) => state.invalidate);
  const field = useMemo(() => createFieldMaterial(), []);

  const geometry = useMemo(() => {
    const buffer = new BufferGeometry();
    // position carries the mark in pixels (x, y) and the depth (z).
    const position = new Float32Array(data.count * 3);
    for (let i = 0; i < data.count; i += 1) {
      position[i * 3] = data.view[i * 2];
      position[i * 3 + 1] = data.view[i * 2 + 1];
      position[i * 3 + 2] = data.depth[i];
    }
    buffer.setAttribute("position", new BufferAttribute(position, 3));
    buffer.setAttribute("aAnchor", new BufferAttribute(data.anchor, 1));
    buffer.setAttribute("aGroup", new BufferAttribute(data.group, 1));
    buffer.setAttribute("aSeed", new BufferAttribute(data.seed, 1));
    return buffer;
  }, [data]);

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => field.dispose(), [field]);
  useEffect(() => {
    field.setColours(colours);
    field.setQuiet(data.quiet);
    field.setHero(data.hero);
    invalidate();
  }, [field, colours, data, geometry, invalidate]);

  useFrame((state, delta) => {
    const frame = inputs.frame();
    // Eased by time, so the same at any frame rate: colour in about 120ms, reveal in about 480ms.
    const step = still ? 1 : Math.min(1, delta);
    eased.presence += (frame.pointerOn - eased.presence) * (still ? 1 : 1 - Math.exp(-step / 0.05));
    eased.reveal += (frame.reveal - eased.reveal) * (still ? 1 : 1 - Math.exp(-step / 0.16));
    field.update({
      width: state.size.width,
      height: state.size.height,
      scroll: frame.scroll,
      travel: frame.travel,
      time: state.clock.elapsedTime,
      dpr: state.viewport.dpr,
      reveal: eased.reveal,
      motion: !still,
      pointer: { x: frame.pointerX, y: frame.pointerY, presence: eased.presence },
    });
  });

  return <points geometry={geometry} material={field.material} frustumCulled={false} />;
}
