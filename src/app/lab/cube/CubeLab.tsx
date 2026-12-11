"use client";

import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Boot } from "@/components/boot/Boot";
import type { BootInfo } from "@/components/boot/driver";
import { Mark } from "@/components/Mark";
import { useTheme } from "@/lib/theme/ThemeProvider";

const subscribeNone = () => () => {};

/** What the harness's Home slot is called to the boot. */
const HOME_SLOT = "[data-lab-home] svg";

function describe(info: BootInfo | null): string {
  if (!info) return "starting";
  switch (info.phase) {
    case "solving":
      return info.total > 0 ? `turn ${info.done} of ${info.total}` : "loading";
    case "landed":
      return "landed";
    default:
      return info.phase;
  }
}

/**
 * The harness for the boot: the same <Boot> component the site mounts, with a
 * stand-in Home slot and hero lines to land on, a Replay, the theme, and a
 * slider that takes over the load by hand (the cube turns as it rises, and
 * turns back as it falls, until the last turn). "Real load" gives the load
 * back to the milestones.
 */
export function CubeLab({ title }: { title: ReactNode }) {
  const { theme, toggle } = useTheme();
  const [runId, setRunId] = useState(0);
  const [info, setInfo] = useState<BootInfo | null>(null);
  const [load, setLoad] = useState<number | null>(null);
  const manual = useRef<number | null>(null);
  const mounted = useSyncExternalStore(
    subscribeNone,
    () => true,
    () => false,
  );

  const drive = (value: number | null) => {
    manual.current = value;
    setLoad(value);
  };
  const replay = () => {
    setInfo(null);
    setRunId((id) => id + 1);
  };

  return (
    <>
      <Boot
        variant="lab"
        runId={runId}
        manual={manual}
        onInfo={setInfo}
        homeSelector={HOME_SLOT}
      />

      <span
        data-lab-home
        className="frost fixed top-6 left-1/2 z-(--z-taskbar) flex size-10 -translate-x-1/2 items-center justify-center rounded-pill text-ink"
      >
        <Mark className="block size-4" />
      </span>

      <div className="flex flex-col gap-4">
        <div data-arrive>{title}</div>
        <p data-arrive className="type-body-lg max-w-105 text-ink-2">
          The boot, as the site runs it. Replay plays it again; the slider takes
          the load by hand.
        </p>
      </div>

      {/* At the body, above the boot's overlay (a page stacking context could not rise over it). */}
      {mounted
        ? createPortal(
            <div
              data-cube-lab
              data-phase={info?.phase ?? "starting"}
              className="stone fixed bottom-4 left-4 z-(--z-cursor) flex max-w-[calc(100%-2rem)] flex-wrap items-center gap-3 rounded-lg px-4 py-3"
            >
              <span className="eyebrow">Boot harness</span>
              <button type="button" className="btn btn-ghost" onClick={replay}>
                Replay
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  toggle();
                  // The run reads the theme's colours when it starts: start it once the new theme is on <html>.
                  requestAnimationFrame(replay);
                }}
              >
                {theme === "dark" ? "Light" : "Dark"}
              </button>
              <label className="type-label flex items-center gap-2 text-ink-2 uppercase">
                Load
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={load ?? info?.progress ?? 0}
                  aria-valuetext={`${load ?? info?.progress ?? 0} percent`}
                  onChange={(event) => drive(Number(event.target.value))}
                  className="w-40 accent-(--accent)"
                />
              </label>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={load === null}
                onClick={() => drive(null)}
              >
                Real load
              </button>
              <span
                data-boot-status
                className="type-label text-ink-3 uppercase tabular-nums"
              >
                {describe(info)}
              </span>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
