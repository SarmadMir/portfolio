/**
 * A beat's story, as the page's scroll tells it: the setup, the play, then the
 * visitor's turn. Progress runs from 0, as the game's window comes into view,
 * to 1, with the window centred. Motion code measures it and sets it on the
 * beat (`[data-beat]`); the games draw it on their title screen. The
 * thresholds live here so the words and the games agree.
 *
 * With no story (reduced motion, scripts off, a game already started) the
 * games show their plain title screen.
 */
export const STORY = { setup: 0.3, play: 0.9 } as const;

export type StoryStep = 0 | 1 | 2;

export function storyStep(progress: number): StoryStep {
  if (progress < STORY.setup) return 0;
  return progress < STORY.play ? 1 : 2;
}

/** How far through the span from..to the progress is, 0 to 1. */
export function within(progress: number, from: number, to: number): number {
  return Math.min(1, Math.max(0, (progress - from) / (to - from)));
}

/** The event a beat dispatches when its progress changes; its detail is the progress, or null when the story stops. */
export const STORY_EVENT = "story";
/** The custom property that holds a beat's last progress, for a game that mounts mid-story. */
export const STORY_PROPERTY = "--story";

function read(beat: HTMLElement): number | null {
  const value = beat.style.getPropertyValue(STORY_PROPERTY);
  return value === "" ? null : Number(value);
}

/**
 * Follows the story of the beat that holds `element`: calls back at once with
 * its progress (null when there is none), then on every change. Returns the
 * function that stops listening.
 */
export function followStory(element: Element | null, listener: (progress: number | null) => void): () => void {
  const beat = element?.closest<HTMLElement>("[data-beat]");
  if (!beat) {
    listener(null);
    return () => {};
  }
  const onStory = (event: Event) => listener((event as CustomEvent<number | null>).detail);
  beat.addEventListener(STORY_EVENT, onStory);
  listener(read(beat));
  return () => beat.removeEventListener(STORY_EVENT, onStory);
}
