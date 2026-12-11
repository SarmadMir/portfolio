"use client";

import { View } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type Ref } from "react";
import { BufferAttribute, BufferGeometry } from "three";
import { useSharedCanvas } from "@/lib/three/CanvasHost";
import { createFieldMaterial, type FieldColours } from "./field-material";
import { contentScroll, type FieldData } from "./formations";
import { fieldSignals } from "./signals";

interface FieldSceneProps {
  data: FieldData;
  colours: FieldColours;
  /** Reduced motion: the field at rest. No breath, no lean, frames only when the page moves. */
  still: boolean;
}

/** Where the pointer is and how present it is; eased, so a particle's change of colour takes about duration-fast. */
const pointer = { x: -9999, y: -9999, target: 0, presence: 0 };
/** The reveal as drawn: eased towards fieldSignals.reveal over about duration-slow. */
const shown = { value: 0 };

/**
 * The field on the shared canvas: one points buffer, one draw call, fixed
 * behind the page. The tracked element is the whole viewport.
 */
export default function FieldScene(props: FieldSceneProps) {
  const ref = useRef<HTMLElement>(null);
  useSharedCanvas(ref, props.still ? "demand" : "always");
  return (
    <View ref={ref as Ref<HTMLElement>} className="pointer-events-none fixed inset-0" data-field-view aria-hidden>
      <Points {...props} />
    </View>
  );
}

function Points({ data, colours, still }: FieldSceneProps) {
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
  // The buffers exist: the boot counts this as one of the things it waited for.
  useEffect(() => {
    fieldSignals.ready = true;
    return () => {
      fieldSignals.ready = false;
    };
  }, []);
  useEffect(() => () => field.dispose(), [field]);
  useEffect(() => {
    field.setColours(colours);
    invalidate();
  }, [field, colours, invalidate]);

  // The pointer: a mouse is present while it moves over the page; a finger while it is down.
  useEffect(() => {
    const move = (event: PointerEvent) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      if (event.pointerType !== "touch") pointer.target = 1;
      invalidate();
    };
    const down = (event: PointerEvent) => {
      if (event.pointerType === "touch") {
        pointer.x = event.clientX;
        pointer.y = event.clientY;
        pointer.target = 1;
      }
    };
    const gone = () => {
      pointer.target = 0;
      invalidate();
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down, { passive: true });
    window.addEventListener("pointerup", gone, { passive: true });
    window.addEventListener("pointercancel", gone, { passive: true });
    document.documentElement.addEventListener("pointerleave", gone);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", gone);
      window.removeEventListener("pointercancel", gone);
      document.documentElement.removeEventListener("pointerleave", gone);
    };
  }, [invalidate]);

  useFrame((state, delta) => {
    // Eased by time, so the same at any frame rate: colour in about 120ms, reveal in about 480ms.
    const step = still ? 1 : Math.min(1, delta);
    pointer.presence += (pointer.target - pointer.presence) * (still ? 1 : 1 - Math.exp(-step / 0.05));
    shown.value += (fieldSignals.reveal - shown.value) * (still ? 1 : 1 - Math.exp(-step / 0.16));
    field.update({
      width: state.size.width,
      height: state.size.height,
      scroll: contentScroll(window.scrollY, fieldSignals.pin),
      travel: fieldSignals.travel,
      time: state.clock.elapsedTime,
      dpr: state.viewport.dpr,
      reveal: shown.value,
      motion: !still,
      pointer: { x: pointer.x, y: pointer.y, presence: pointer.presence },
    });
  });

  return <points geometry={geometry} material={field.material} frustumCulled={false} />;
}
