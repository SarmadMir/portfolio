import { STORY_EVENT, STORY_PROPERTY, storyStep } from "@/components/play/story";
import { ScrollTrigger } from "@/lib/motion/gsap";

/**
 * Play's beats, told by the scroll. For each beat (`[data-beat]`) the progress
 * runs from the moment its game's floor comes into view (70% of the way down
 * the game) to the game standing in the middle of the screen: the setup is
 * seen, not played below the fold, and the visitor's turn begins where the eye is.
 * It is set on the beat (a custom property, so a game that mounts mid-story
 * can read it, and an event, so a mounted one hears it), the hairline beside
 * the words fills with it, and `data-step` says which of the three steps is
 * being told. The game draws the rest. Returns what stops the story: the games
 * go back to their still title screens.
 */
export function story(): () => void {
  const beats = [...document.querySelectorAll<HTMLElement>("[data-beat]")];
  const stops = beats.map((beat) => {
    const game = beat.querySelector<HTMLElement>("[data-game]");
    if (!game) return () => {};
    const rail = beat.querySelector<HTMLElement>("[data-story-rail]");
    let step = -1;
    let last = -1;
    const tell = (progress: number) => {
      const p = Math.round(progress * 1000) / 1000;
      if (p === last) return;
      last = p;
      beat.style.setProperty(STORY_PROPERTY, String(p));
      beat.dispatchEvent(new CustomEvent<number | null>(STORY_EVENT, { detail: p }));
      if (rail) rail.style.scale = `1 ${p}`;
      const now = storyStep(p);
      if (now !== step) {
        step = now;
        beat.dataset.step = String(now);
      }
    };

    // Where the story starts and ends, in page scroll: for tests and for anyone reading the page.
    const publish = (start: number, end: number) => {
      beat.dataset.storyStart = String(Math.round(start));
      beat.dataset.storyEnd = String(Math.round(end));
    };

    beat.dataset.story = "on";
    const trigger = ScrollTrigger.create({
      trigger: game,
      start: () => `top+=${Math.round(game.offsetHeight * 0.7)} bottom`,
      end: "center center",
      invalidateOnRefresh: true,
      onUpdate: (self) => tell(self.progress),
      onRefresh: (self) => {
        publish(self.start, self.end);
        tell(self.progress);
      },
    });
    publish(trigger.start, trigger.end);
    tell(trigger.progress);

    return () => {
      trigger.kill();
      delete beat.dataset.story;
      delete beat.dataset.step;
      delete beat.dataset.storyStart;
      delete beat.dataset.storyEnd;
      beat.style.removeProperty(STORY_PROPERTY);
      if (rail) rail.style.scale = "";
      beat.dispatchEvent(new CustomEvent<number | null>(STORY_EVENT, { detail: null }));
    };
  });
  return () => {
    for (const stop of stops) stop();
  };
}
