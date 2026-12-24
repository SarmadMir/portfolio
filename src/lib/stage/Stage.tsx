"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { contentScroll } from "@/components/field/formations";
import { fieldSignals } from "@/components/field/signals";
import { useReducedMotion } from "@/lib/motion/useReducedMotion";
import { stage, type StageStatus } from "./client";
import type { FromStage, StageFrame, StageSize, ToStage } from "./protocol";
import { canMakeWebGL } from "./webgl";

/** The canvas is drawn at the device's pixel ratio, between 1 and 2. */
const size = (): StageSize => ({
  width: window.innerWidth,
  height: window.innerHeight,
  dpr: Math.min(2, Math.max(1, window.devicePixelRatio || 1)),
});

/** Canvases that already have a renderer: a canvas can be handed over only once. */
const started = new WeakSet<HTMLCanvasElement>();

/** The worker that holds the canvas, if one does. There is never more than one. */
let worker: Worker | null = null;

/**
 * Starts the renderer for a canvas. Where the browser can, the canvas is handed
 * to a worker and three never runs on the page's thread. Where it cannot, the
 * same renderer is loaded here instead.
 *
 * A worker can accept a canvas and still be unable to draw on it (Safari 16
 * has OffscreenCanvas but no WebGL in workers), or its script can fail to
 * load. The canvas is gone by then, so `refused` asks for a new one to start
 * again on the page. If the page cannot draw either, the stage has failed: that
 * is asked before three is loaded here, so a browser with no WebGL at all never
 * parses and runs three on the page's thread.
 */
function start(canvas: HTMLCanvasElement, inWorker: boolean, refused: () => void) {
  const reply = (message: FromStage) => stage.hear(message);
  worker?.terminate();
  worker = null;

  if (inWorker && typeof Worker !== "undefined" && "transferControlToOffscreen" in canvas) {
    const made = new Worker(new URL("./stage.worker.ts", import.meta.url), { type: "module" });
    worker = made;
    let heard = false;
    const refuse = () => {
      if (worker !== made) return;
      made.terminate();
      worker = null;
      refused();
    };
    made.onmessage = (event: MessageEvent<FromStage>) => {
      if (event.data.type === "failed") return refuse();
      heard = true;
      reply(event.data);
    };
    // Its script did not load, or it threw before it could say anything. Once it has drawn, an error is its own to log.
    made.onerror = () => {
      if (!heard) refuse();
    };
    const offscreen = canvas.transferControlToOffscreen();
    made.postMessage({ type: "init", canvas: offscreen, ...size() } satisfies ToStage, [offscreen]);
    stage.connect((message) => made.postMessage(message));
    return;
  }

  if (!canMakeWebGL()) {
    reply({ type: "failed" });
    return;
  }
  import("./core")
    .then(({ handle }) => {
      handle({ type: "init", canvas, ...size() }, reply);
      stage.connect((message) => handle(message, reply));
    })
    .catch(() => reply({ type: "failed" }));
}

const serverStatus: StageStatus = { wanted: false, ready: false, failed: false };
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
  // Set once a worker has turned out not to be able to draw: the renderer runs on the page, on a new canvas.
  const [onPage, setOnPage] = useState(false);

  useEffect(() => {
    stage.set({ still });
  }, [still]);

  useEffect(() => {
    const element = canvas.current;
    if (!status.wanted || !element || started.has(element)) return;
    // In a task of its own: making the worker and handing it the canvas should not lengthen the task that asked.
    const timer = window.setTimeout(() => {
      started.add(element);
      start(element, !onPage, () => setOnPage(true));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [status.wanted, onPage]);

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
    let last: StageFrame | null = null;
    const tell = () => {
      const scroll = contentScroll(window.scrollY, fieldSignals.pin);
      const { travel, reveal } = fieldSignals;
      const moved =
        !last || last.scroll !== scroll || last.travel !== travel || last.reveal !== reveal || last.pointerX !== pointer.x || last.pointerY !== pointer.y || last.pointerOn !== pointer.on;
      if (moved) {
        last = { scroll, travel, reveal, pointerX: pointer.x, pointerY: pointer.y, pointerOn: pointer.on };
        stage.frame(last);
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
      // A canvas that was handed to a worker cannot be taken back: starting again on the page needs a new one.
      key={onPage ? "page" : "worker"}
      ref={canvas}
      aria-hidden
      data-stage={status.failed ? "failed" : status.ready ? "ready" : status.wanted ? "starting" : "idle"}
      data-boot-canvas
      className="pointer-events-none fixed inset-0 size-full"
      style={{ zIndex: "var(--canvas-z, var(--z-field))" }}
    />
  );
}
