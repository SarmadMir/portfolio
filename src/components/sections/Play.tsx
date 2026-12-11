import type { ReactNode } from "react";
import { GameSlot } from "@/components/play/GameSlot";
import { Pending } from "@/components/ui/Pending";
import { PLAY } from "@/content/play";
import { Section } from "./Section";

type Game = keyof typeof PLAY;

/** A game in a window: the same slab and title bar as a Work window, closed until the visitor presses Play. */
function GameWindow({ game, children }: { game: Game; children: ReactNode }) {
  const beat = PLAY[game];
  return (
    <div data-window={game} data-reveal="open" className="stone overflow-hidden rounded-lg shadow-stone">
      <div className="stone flex h-8 items-center justify-between border-b border-line px-4 [--stone:var(--surface-2)]">
        <span className="type-taskbar">{beat.title}</span>
        <span className="type-label text-ink-2 uppercase">{beat.tag}</span>
      </div>
      <div className="p-4 md:p-6">{children}</div>
    </div>
  );
}

/**
 * The beat's words, in the order its story plays: who plays it, what the game
 * shows, then the visitor's turn. Beside them a hairline fills as the story
 * runs (from 1024px, with motion); otherwise it is not drawn.
 */
function Words({ game }: { game: Game }) {
  const beat = PLAY[game];
  return (
    <div data-field-quiet className="relative lg:pl-10">
      <div aria-hidden data-story-track className="absolute inset-y-0 left-0 hidden w-px bg-line">
        <span data-story-rail className="absolute inset-0 origin-top bg-ink [scale:1_0]" />
      </div>
      <div data-reveal-stagger className="flex flex-col gap-4 md:gap-6">
        <h3 id={`${game}-title`} className="type-title-2">
          {beat.title}
        </h3>
        <p className="type-body-lg md:max-w-105">
          <Pending>{beat.line}</Pending>
        </p>
        <p className="type-body text-ink-2 md:max-w-105">{beat.story}</p>
        <div className="flex flex-col gap-2">
          <span className="eyebrow">{beat.cue}</span>
          <p className="type-small text-ink-2 md:max-w-105">{beat.how}</p>
        </div>
      </div>
    </div>
  );
}

/**
 * Play: two things Sarmad plays, each one something the visitor can play too.
 * Basketball is a free throw; chess is a board with an opponent that answers.
 * Each is a beat with a story: as its window comes into view the game's title
 * screen plays it (a shot that drops through, an opening), scrubbed by the
 * scroll, and then it is the visitor's turn. Under reduced motion, and with no
 * script, the title screen is still. The field gathers a shot's arc over the
 * first and carries the board's grid out past the second.
 */
export function Play() {
  return (
    <Section id="play" title="Play">
      <div className="mt-6 flex flex-col gap-16 md:mt-12 md:gap-24">
        <article
          aria-labelledby="basketball-title"
          data-beat="basketball"
          className="flex flex-col gap-6 md:gap-8 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center lg:gap-20"
        >
          <Words game="basketball" />
          <GameWindow game="basketball">
            <GameSlot game="basketball" field="arc" />
          </GameWindow>
        </article>

        <article
          aria-labelledby="chess-title"
          data-beat="chess"
          className="flex flex-col gap-6 md:gap-8 lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-center lg:gap-20"
        >
          <div className="lg:order-2">
            <Words game="chess" />
          </div>
          <div className="mx-auto w-full max-w-140 md:mx-0 lg:order-1 lg:mx-auto">
            <GameWindow game="chess">
              <GameSlot game="chess" field="lattice" />
            </GameWindow>
          </div>
        </article>
      </div>
    </Section>
  );
}
