/**
 * The players' transport in its static state: Play as text, the scrub track,
 * the time in tabular label. No media is supplied yet, so it rests at zero and
 * is disabled; step 4 of the build wires it to a real <video> or audio buffer.
 */
export function Transport({ className = "" }: { className?: string }) {
  return (
    <div data-transport className={`flex items-center gap-3 md:gap-4 ${className}`}>
      <button type="button" disabled className="type-taskbar h-11 min-w-11 px-2 text-ink-3 md:h-10 md:min-w-0 md:px-1">
        Play
      </button>
      <div
        role="slider"
        aria-label="Seek"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={0}
        aria-valuetext="No media yet"
        aria-disabled="true"
        className="relative flex h-2 flex-1 items-center"
      >
        <span className="absolute inset-x-0 h-0.5 bg-line-strong" />
        <span className="absolute left-0 h-0.5 w-0 bg-accent" />
        <span className="absolute left-0 size-3 rounded-sm bg-ink" />
      </div>
      <span className="type-label text-ink-2 tabular-nums">00:00 / 00:00</span>
    </div>
  );
}
