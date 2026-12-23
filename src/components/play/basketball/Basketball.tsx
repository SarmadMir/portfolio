"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/lib/motion/useReducedMotion";
import type { GameProps } from "../GameSlot";
import { followStory } from "../story";
import { demoMoment, demoScene } from "./demo";
import { drawScene, FLASH_MS, makeView, netSwing, PREVIEW_POINTS, PREVIEW_STEP, toWorld, type Palette, type Scene } from "./draw";
import {
  MIN_SPEED,
  START,
  advance,
  aimFromDrag,
  aimFromKeys,
  aimText,
  createGame,
  previewArc,
  resetGame,
  shoot,
  type Aim,
} from "./physics";

const ANGLE_STEP = 2;
const POWER_STEP = 0.04;
const MIN_POWER = 0.2;
const DEFAULT_ANGLE = 50;
const DEFAULT_POWER = 0.88;
const MAX_DPR = 2;
/** Quiet time after the last arrow key before the aim is spoken, so holding a key does not flood the region. */
const AIM_ANNOUNCE_MS = 400;

const ARIA_LABEL =
  "Basketball free throw. Drag back from the ball and release to shoot, or use the arrow keys to aim, space to shoot and R to reset.";

interface Score {
  made: number;
  shots: number;
}

/** The tokens, as the browser resolves them now. Read at mount and again when the theme changes. */
function readPalette(): Palette {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string) => style.getPropertyValue(name).trim();
  return { lineStrong: read("--line-strong"), ink: read("--ink"), ink2: read("--ink-2"), accentText: read("--accent-text") };
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * A side-on free throw on one canvas. Until Play is pressed it is a still picture with no loop;
 * after that the loop runs only while the tab is visible and the stage is on screen.
 * The mutable game lives inside the effect; React hears only about results.
 */
export default function Basketball({ started, onLive }: GameProps) {
  const reduced = useReducedMotion();
  // Read inside the game's loop, so a change of the preference never rebuilds the game or its tally.
  const reducedRef = useRef(reduced);
  useEffect(() => {
    reducedRef.current = reduced;
  }, [reduced]);
  const [score, setScore] = useState<Score>({ made: 0, shots: 0 });
  const [announcement, setAnnouncement] = useState("");
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controlRef = useRef<{ reset: () => void } | null>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!stage || !canvas || !ctx) return;

    let palette = readPalette();
    let view = makeView(stage.clientWidth || 1, stage.clientHeight || 1);
    const game = started ? createGame() : null;
    const aim = { angleDeg: DEFAULT_ANGLE, power: DEFAULT_POWER, keys: false, drag: null as Aim | null, dragging: false };
    const fx = { flashUntil: 0, spin: 0 };
    const tally = { made: 0, shots: 0 };

    const currentAim = (): Aim | null => {
      if (aim.drag) return aim.drag;
      return aim.keys ? aimFromKeys(aim.angleDeg, aim.power) : null;
    };

    /** The beat's story, while the game has not started: its title screen plays it. */
    let story: number | null = null;

    const render = (now: number) => {
      if (!game && story !== null) {
        drawScene(ctx, view, demoScene(story), palette);
        return;
      }
      const shown = game && game.phase === "ready" ? currentAim() : null;
      const left = fx.flashUntil - now;
      const scene: Scene = {
        ball: game ? game.ball : START,
        spin: fx.spin,
        preview: shown ? previewArc(START, shown.vx, shown.vy, PREVIEW_POINTS, PREVIEW_STEP) : null,
        // Reduced motion: the accent holds for the 480 ms and then goes, with no fade and no swing.
        flash: left > 0 ? (reducedRef.current ? 1 : left / FLASH_MS) : 0,
        swing: left > 0 && !reducedRef.current ? netSwing(1 - left / FLASH_MS) : 0,
      };
      drawScene(ctx, view, scene, palette);
    };

    const resize = () => {
      const width = stage.clientWidth;
      const height = stage.clientHeight;
      if (!width || !height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      view = makeView(width, height);
      render(performance.now());
    };

    const sizeObserver = new ResizeObserver(resize);
    sizeObserver.observe(stage);
    const themeObserver = new MutationObserver(() => {
      palette = readPalette();
      render(performance.now());
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    resize();

    if (!game) {
      const stopStory = followStory(stage, (progress) => {
        story = progress;
        if (progress === null) delete canvas.dataset.demo;
        else canvas.dataset.demo = demoMoment(progress);
        render(performance.now());
      });
      return () => {
        stopStory();
        delete canvas.dataset.demo;
        sizeObserver.disconnect();
        themeObserver.disconnect();
      };
    }

    // The aim is announced once the keys go quiet; a result, a shot or a reset cancels a pending one.
    let aimTimer: ReturnType<typeof setTimeout> | undefined;
    const cancelAim = () => clearTimeout(aimTimer);
    const announceAim = () => {
      cancelAim();
      aimTimer = setTimeout(() => setAnnouncement(aimText(aim.angleDeg, aim.power)), AIM_ANNOUNCE_MS);
    };

    const publish = (message: string) => {
      cancelAim();
      setScore({ made: tally.made, shots: tally.shots });
      setAnnouncement(message);
    };

    const fire = (chosen: Aim | null) => {
      aim.drag = null;
      aim.dragging = false;
      if (!chosen || chosen.speed < MIN_SPEED) return;
      cancelAim();
      if (shoot(game, chosen.vx, chosen.vy)) {
        tally.shots += 1;
        aim.keys = false;
        setScore({ made: tally.made, shots: tally.shots });
      }
    };

    const reset = () => {
      resetGame(game);
      tally.made = 0;
      tally.shots = 0;
      fx.flashUntil = 0;
      aim.keys = false;
      aim.drag = null;
      aim.dragging = false;
      aim.angleDeg = DEFAULT_ANGLE;
      aim.power = DEFAULT_POWER;
      publish("");
      render(performance.now());
    };
    controlRef.current = { reset };

    const aimFromPointer = (event: PointerEvent): Aim => {
      const rect = canvas.getBoundingClientRect();
      const at = toWorld(view, event.clientX - rect.left, event.clientY - rect.top);
      return aimFromDrag(at.x - START.x, at.y - START.y);
    };

    const onPointerDown = (event: PointerEvent) => {
      if (!event.isPrimary || game.phase !== "ready") return;
      canvas.setPointerCapture(event.pointerId);
      aim.dragging = true;
      aim.keys = false;
      aim.drag = aimFromPointer(event);
      canvas.focus({ preventScroll: true });
    };
    const onPointerMove = (event: PointerEvent) => {
      if (aim.dragging) aim.drag = aimFromPointer(event);
    };
    const onPointerUp = (event: PointerEvent) => {
      if (!aim.dragging) return;
      fire(aimFromPointer(event));
    };
    const onPointerCancel = () => {
      aim.drag = null;
      aim.dragging = false;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key;
      // Browser and system shortcuts (Cmd+R reloads) are not the game's.
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (key === "r" || key === "R") {
        event.preventDefault();
        reset();
        return;
      }
      if (game.phase !== "ready") return;
      if (key === "ArrowLeft") aim.angleDeg -= ANGLE_STEP;
      else if (key === "ArrowRight") aim.angleDeg += ANGLE_STEP;
      else if (key === "ArrowUp") aim.power += POWER_STEP;
      else if (key === "ArrowDown") aim.power -= POWER_STEP;
      else if (key === " " || key === "Enter") {
        event.preventDefault();
        if (!event.repeat) fire(aimFromKeys(aim.angleDeg, aim.power));
        return;
      } else return;
      event.preventDefault();
      aim.angleDeg = Math.min(85, Math.max(5, aim.angleDeg));
      aim.power = Math.min(1, Math.max(MIN_POWER, aim.power));
      aim.keys = true;
      announceAim();
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerCancel);
    canvas.addEventListener("keydown", onKeyDown);

    // The loop: runs only while the tab is visible and the stage is on screen.
    let raf = 0;
    let last = 0;
    let running = false;
    let onScreen = true;

    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      const dt = (now - last) / 1000;
      last = now;
      const wasFlying = game!.phase === "flight";
      const events = advance(game!, dt);
      if (wasFlying && !reducedRef.current) fx.spin += (game!.ball.vx / 3) * dt;
      if (events.made) {
        tally.made += 1;
        fx.flashUntil = now + FLASH_MS;
        publish(`Made. ${tally.made} made from ${tally.shots} shots.`);
      } else if (events.rested && !game!.scored) {
        publish(`Missed. ${tally.made} made from ${tally.shots} shots.`);
      }
      render(now);
    }

    const sync = () => {
      const shouldRun = onScreen && !document.hidden;
      if (shouldRun && !running) {
        running = true;
        // The first frame after a pause must not see the time spent away.
        last = performance.now();
        raf = requestAnimationFrame(frame);
      } else if (!shouldRun && running) {
        running = false;
        cancelAnimationFrame(raf);
      }
    };

    const visibility = new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1]?.isIntersecting ?? true;
      sync();
    });
    visibility.observe(stage);
    document.addEventListener("visibilitychange", sync);
    sync();

    return () => {
      cancelAim();
      running = false;
      cancelAnimationFrame(raf);
      visibility.disconnect();
      document.removeEventListener("visibilitychange", sync);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerCancel);
      canvas.removeEventListener("keydown", onKeyDown);
      sizeObserver.disconnect();
      themeObserver.disconnect();
      controlRef.current = null;
    };
  }, [started]);

  // After Play the canvas takes focus so the keyboard path works at once.
  useEffect(() => {
    if (!started) return;
    canvasRef.current?.focus({ preventScroll: true });
    onLive();
  }, [started, onLive]);

  return (
    <div>
      {/* The finger belongs to the page until the game is played: only then does the stage keep it (touch-none). */}
      <div ref={stageRef} className={`stone relative aspect-4/5 w-full overflow-hidden rounded-md ring-line [--stone:var(--surface-2)] md:aspect-video ${started ? "touch-none" : ""}`}>
        <canvas
          ref={canvasRef}
          role="application"
          aria-label={ARIA_LABEL}
          tabIndex={started ? 0 : undefined}
          className="absolute inset-0 size-full focus-visible:-outline-offset-2"
        />
      </div>
      <div className="mt-3 flex items-center justify-between gap-4">
        <p className="type-label tabular-nums text-ink-2">
          MADE {pad(score.made)} · SHOTS {pad(score.shots)}
        </p>
        <button
          type="button"
          className="btn btn-ghost min-h-12"
          disabled={!started}
          onClick={() => {
            controlRef.current?.reset();
            canvasRef.current?.focus({ preventScroll: true });
          }}
        >
          Reset
        </button>
      </div>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
