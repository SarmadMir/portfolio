"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";

type Game = "basketball" | "chess";

/** What a game takes: whether it has been started, and a call to make once focus is inside it. */
export interface GameProps {
  started: boolean;
  onLive: () => void;
}

const STAGE: Record<Game, string> = {
  basketball: "aspect-4/5 md:aspect-video",
  chess: "aspect-square",
};

const FRAME: Record<Game, string> = {
  basketball: "stone rounded-md ring-line [--stone:var(--surface-2)]",
  chess: "rounded-md ring-line",
};

const COPY: Record<Game, { label: string; hint: string | null }> = {
  basketball: { label: "Play basketball", hint: "Drag back and release. Or arrow keys and space." },
  chess: { label: "Play chess", hint: null },
};

/** The game's own shape, empty: the stage, then the row its controls sit in. */
function Frame({ game }: { game: Game }) {
  return (
    <>
      <div aria-hidden className={`${STAGE[game]} ${FRAME[game]}`} />
      <div aria-hidden className="mt-3 h-12" />
    </>
  );
}

// Each game is its own chunk, fetched when its beat is near the viewport or its start control is
// focused or hovered. The frame stands in until the chunk has arrived, so the page never changes height.
const Basketball = dynamic<GameProps>(() => import("./basketball/Basketball"), { ssr: false, loading: () => <Frame game="basketball" /> });
const Chess = dynamic<GameProps>(() => import("./chess/Chess"), { ssr: false, loading: () => <Frame game="chess" /> });

/** How far outside the viewport a game starts loading. */
const NEAR = "600px";

/**
 * Where a game goes. The start control lives here, in the server HTML, so a keyboard visitor
 * reaches it by tabbing from the top of the page without scrolling and without the chunk. Until the
 * visitor is near it (or reaches the control) the rest is an empty frame of the game's own shape, so
 * nothing moves when the game arrives. `field` names the formation the particle field gathers around
 * the stage: the marker carrying it is in the first HTML.
 */
export function GameSlot({ game, field }: { game: Game; field: string }) {
  const slot = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [started, setStarted] = useState(false);
  // The control stays (and keeps focus) until the game has taken focus itself.
  const [live, setLive] = useState(false);

  useEffect(() => {
    const element = slot.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: NEAR },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const onLive = useCallback(() => setLive(true), []);
  const Loaded = game === "basketball" ? Basketball : Chess;
  const copy = COPY[game];

  return (
    <div ref={slot} data-game={game} data-loaded={near} data-started={started} className="relative">
      <div aria-hidden data-field={field} className={`pointer-events-none absolute inset-x-0 top-0 ${STAGE[game]}`} />
      {near ? <Loaded started={started} onLive={onLive} /> : <Frame game={game} />}
      {live ? null : (
        <div data-game-start className={`absolute inset-x-0 top-0 flex flex-col items-center justify-center gap-3 p-4 text-center ${STAGE[game]}`}>
          <button
            type="button"
            aria-label={copy.label}
            className="btn btn-primary min-h-12"
            onFocus={() => setNear(true)}
            onPointerEnter={() => setNear(true)}
            onClick={() => {
              setNear(true);
              setStarted(true);
            }}
          >
            Play
          </button>
          {copy.hint ? <p className="type-small text-ink-2">{copy.hint}</p> : null}
        </div>
      )}
    </div>
  );
}
