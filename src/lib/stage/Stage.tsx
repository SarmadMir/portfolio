"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { contentScroll } from "@/components/field/formations";
import { fieldSignals } from "@/components/field/signals";
import { useReducedMotion } from "@/lib/motion/useReducedMotion";
import { stage, type StageStatus } from "./client";
import type { FromStage, StageSize, ToStage } from "./protocol";

/** The canvas is drawn at the device's pixel ratio, between 1 and 2. */
const size = (): StageSize => ({
  width: window.innerWidth,
  height: window.innerHeight,
  dpr: Math.min(2, Math.max(1, window.devicePixelRatio || 1)),
});

/** Canvases that already have a renderer: a canvas can be handed over only once. */
const started = new WeakSet<HTMLCanvasElement>();

/**
 * Starts the renderer for a canvas. Where the browser can, the canvas is handed
 * to a worker and three never runs on the page's thread. Where it cannot, the
 * same renderer is loaded here instead.
 */
function start(canvas: HTMLCanvasElement) {
  const reply = (message: FromStage) => stage.hear(message);

  if (typeof Worker !== "undefined" && "transferControlToOffscreen" in canvas) {
    const worker = new Worker(new URL("./stage.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<FromStage>) => reply(event.data);
    const offscreen = canvas.transferControlToOffscreen();
    worker.postMessage({ type: "init", canvas: offscreen, ...size() } satisfies ToStage, [offscreen]);
    stage.connect((message) => worker.postMessage(message));
    return;
  }

  void import("./core").then(({ handle }) => {
    handle({ type: "init", canvas, ...size() }, reply);
    stage.connect((message) => handle(message, reply));
  });
}

const serverStatus: StageStatus = { wanted: false, ready: false };
const readServerStatus = () => serverStatus;

/** The pointer as the stage wants it: a mouse is present while it moves over the page, a finger while it is down. */
const pointer = { x: -9999, y: -9999, on: 0 };

/**
 * The stage: the page's one canvas, fixed behind everything at z-field, and
 * the one WebGL context. It is an empty element until something asks to be
 * drawn; then the renderer starts, and from then on the page tells it where
 * the scroll and the pointer are whenever they change. While a boot runs the
 * canvas is raised above the boot's veil (styles/boot.css sets --canvas-z).
 */
export function Stage() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const status = useSyncExternalStore(stage.subscribe, stage.snapshot, readServerStatus);
  const still = useReducedMotion();

  useEffect(() => {
    stage.set({ still });
  }, [still]);

  useEffect(() => {
    const element = canvas.current;
    if (!status.wanted || !element || started.has(element)) return;
    started.add(element);
    start(element);
  }, [status.wanted]);

  useEffect(() => {
    if (!status.wanted) return;

    const resize = () => stage.send({ type: "resize", ...size() });
    const move = (event: PointerEvent) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      if (event.pointerType !== "touch") pointer.on = 1;
    };
    const down = (event: PointerEvent) => {
      if (event.pointerType !== "touch") return;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.on = 1;
    };
    const gone = () => {
      pointer.on = 0;
    };
    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down, { passive: true });
    window.addEventListener("pointerup", gone, { passive: true });
    window.addEventListener("pointercancel", gone, { passive: true });
    document.documentElement.addEventListener("pointerleave", gone);

    // Once a frame, tell the stage where the page is, if it has moved.
    let handle = 0;
    let last = "";
    const tell = () => {
      const scroll = contentScroll(window.scrollY, fieldSignals.pin);
      const key = `${scroll}|${fieldSignals.travel}|${fieldSignals.reveal}|${pointer.x}|${pointer.y}|${pointer.on}`;
      if (key !== last) {
        last = key;
        stage.frame({ scroll, travel: fieldSignals.travel, reveal: fieldSignals.reveal, pointerX: pointer.x, pointerY: pointer.y, pointerOn: pointer.on });
      }
      handle = requestAnimationFrame(tell);
    };
    handle = requestAnimationFrame(tell);

    return () => {
      cancelAnimationFrame(handle);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", gone);
      window.removeEventListener("pointercancel", gone);
      document.documentElement.removeEventListener("pointerleave", gone);
    };
  }, [status.wanted]);

  return (
    <canvas
      ref={canvas}
      aria-hidden
      data-stage={status.ready ? "ready" : status.wanted ? "starting" : "idle"}
      data-boot-canvas
      className="pointer-events-none fixed inset-0 size-full"
      style={{ zIndex: "var(--canvas-z, var(--z-field))" }}
    />
  );
}
