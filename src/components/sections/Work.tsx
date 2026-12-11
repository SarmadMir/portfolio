import type { CSSProperties } from "react";
import { Glyph } from "@/components/Glyph";
import { Pending } from "@/components/ui/Pending";
import { Transport } from "@/components/ui/Transport";
import { WORK, type WorkWindow } from "@/content/work";
import { Section } from "./Section";

const counter = (index: number) => `${String(index + 1).padStart(2, "0")} / ${String(WORK.length).padStart(2, "0")}`;

/** One project, opened as a window: a title bar, the facts, the live link, the signature detail on the transport. */
function Window({ work, index }: { work: WorkWindow; index: number }) {
  return (
    <article
      aria-labelledby={`${work.id}-title`}
      data-window={work.id}
      data-reveal="open"
      className="stone flex shrink-0 flex-col overflow-hidden rounded-lg shadow-stone lg:motion-safe:h-full lg:motion-safe:w-(--work-window)"
    >
      <header className="stone flex h-8 shrink-0 items-center justify-between border-b border-line px-4 [--stone:var(--surface-2)]">
        <span className="type-taskbar">{work.title}</span>
        <span className="type-label text-ink-2 tabular-nums">{counter(index)}</span>
      </header>

      {/* Stacked: title, capture, facts, link, in that order. On the strip: the facts in a 320px column, the capture beside them. */}
      <div className="flex min-h-0 flex-1 flex-col gap-5 p-4 md:gap-6 md:p-6 lg:grid lg:grid-cols-[320px_minmax(0,1fr)] lg:grid-rows-[auto_minmax(0,1fr)_auto] lg:gap-x-8">
        <h3 id={`${work.id}-title`} className="type-title-1 lg:col-start-1 lg:row-start-1">
          {work.title}
        </h3>

        <figure className="flex min-h-0 flex-col gap-3 md:gap-4 lg:col-start-2 lg:row-span-3 lg:row-start-1">
          <div data-capture className="stone relative aspect-video overflow-hidden rounded-md [--stone:var(--surface-2)] lg:motion-safe:aspect-auto lg:motion-safe:min-h-0 lg:motion-safe:flex-1">
            <p className="type-small absolute inset-x-4 top-0 bottom-14 flex items-center justify-center text-center">
              <Pending>{work.capture}</Pending>
            </p>
            <Transport className="absolute inset-x-2 bottom-1 md:inset-x-4 md:bottom-4" />
          </div>
          <figcaption className="flex flex-col gap-1">
            <span className="type-title-3">
              <Pending>{work.detail.title}</Pending>
            </span>
            <span className="type-small text-ink-2">
              <Pending>{work.detail.note}</Pending>
            </span>
          </figcaption>
        </figure>

        <dl className="flex flex-col gap-5 md:gap-6 lg:col-start-1 lg:row-start-2">
          <div className="flex flex-col gap-2">
            <dt className="eyebrow">Problem</dt>
            <dd className="type-body text-ink-2">
              <Pending>{work.problem}</Pending>
            </dd>
          </div>
          <div className="flex flex-col gap-2">
            <dt className="eyebrow">What was built</dt>
            <dd className="type-body text-ink-2">
              <Pending>{work.built}</Pending>
            </dd>
          </div>
          <div className="flex flex-col gap-2">
            <dt className="eyebrow">Stack</dt>
            <dd className="type-small text-ink-2">
              <Pending>{work.stack}</Pending>
            </dd>
          </div>
        </dl>

        <a
          href={work.href}
          target="_blank"
          rel="noreferrer"
          className="btn btn-primary max-md:h-12 md:self-start lg:col-start-1 lg:row-start-3 lg:self-end lg:justify-self-start"
        >
          Open live site
          <Glyph name="arrow" className="size-3.5" />
          <span className="sr-only">: {work.title}, opens in a new tab</span>
        </a>
      </div>
    </article>
  );
}

/**
 * Work: windows on a strip. Static state: the first window in view. Under
 * 1024px, and under reduced motion at any width, the windows stack at full
 * width (README: "On mobile and under reduced motion Work stacks vertically").
 * From 1024px with motion allowed the strip is one viewport tall with the
 * windows side by side at space-8 gutters, each --work-window wide
 * (styles/work.css). The stage holds still (sticky, its travel reserved in the
 * same file) and the page's scroll is the strip's travel (motion/work-travel.ts);
 * without script the strip scrolls on its own, so every window is reachable.
 */
export function Work() {
  return (
    <Section
      id="work"
      title="Work"
      titleClassName="lg:motion-safe:sr-only"
      scrollMargin="scroll-mt-14 lg:motion-safe:scroll-mt-0"
      // styles/work.css reserves the strip's travel from the number of windows.
      style={{ "--work-windows": WORK.length } as CSSProperties}
    >
      <div
        data-work-stage
        className="mt-6 md:mt-12 lg:motion-safe:mt-0 lg:motion-safe:flex lg:motion-safe:h-[calc(100dvh-var(--spacing)*16)] lg:motion-safe:flex-col lg:motion-safe:pt-8"
      >
        <ul
          data-work-track
          className="flex flex-col gap-4 md:gap-8 lg:motion-safe:-mx-16 lg:motion-safe:min-h-0 lg:motion-safe:flex-1 lg:motion-safe:flex-row lg:motion-safe:overflow-x-auto lg:motion-safe:px-16"
        >
          {WORK.map((work, index) => (
            // The scrim: while the strip travels, a window out of focus is dimmed by --dim of ground laid over it.
            <li
              key={work.id}
              className="relative after:pointer-events-none after:absolute after:inset-0 after:rounded-lg after:bg-ground after:opacity-[var(--dim,0)] lg:motion-safe:h-full lg:motion-safe:shrink-0"
            >
              <Window work={work} index={index} />
            </li>
          ))}
        </ul>
        <div data-work-progress aria-hidden className="mt-5 hidden items-center gap-4 pb-6 lg:motion-safe:flex">
          <span data-work-count className="type-label text-ink-2 tabular-nums">
            {counter(0)}
          </span>
          <span className="relative h-0.5 flex-1 bg-line">
            <span data-work-bar className="absolute inset-y-0 left-0 w-full origin-left scale-x-0 bg-ink" />
          </span>
          <span data-work-hint className="eyebrow">
            Scroll to travel
          </span>
        </div>
      </div>
    </Section>
  );
}
