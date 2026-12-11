"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

type Game = "basketball" | "chess";

const STAGE: Record<Game, string> = {
  basketball: "aspect-4/5 md:aspect-video",
  chess: "aspect-square",
};

/** The game's own shape, empty: the stage, then the row its controls sit in. */
function Frame({ game }: { game: Game }) {
  return (
    <>
      <div aria-hidden className={STAGE[game]} />
      <div aria-hidden className="mt-3 h-12" />
    </>
  );
}

// Each game is its own chunk, fetched only when its beat is near the viewport.
// The frame stands in until the chunk has arrived, so the page never changes height.
const Basketball = dynamic(() => import("./basketball/Basketball"), { ssr: false, loading: () => <Frame game="basketball" /> });
const Chess = dynamic(() => import("./chess/Chess"), { ssr: false, loading: () => <Frame game="chess" /> });

/** How far outside the viewport a game starts loading. */
const NEAR = "600px";

/**
 * Where a game goes. Until the visitor is near it this is an empty frame of the
 * game's own shape, so nothing moves when the game arrives. `field` names the
 * formation the particle field gathers around the stage: the marker carrying it
 * is in the first HTML, so the field can measure the stage before the game loads.
 */
export function GameSlot({ game, field }: { game: Game; field: string }) {
  const slot = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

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

  return (
    <div ref={slot} data-game={game} data-loaded={near} className="relative">
      <div aria-hidden data-field={field} className={`pointer-events-none absolute inset-x-0 top-0 ${STAGE[game]}`} />
      {near ? game === "basketball" ? <Basketball /> : <Chess /> : <Frame game={game} />}
    </div>
  );
}
