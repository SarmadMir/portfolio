import { site } from "@/config/site";

/**
 * Hero: the name, one line of fact, two actions. The name is the page's LCP
 * element; the field behind it is built in step 4 and never blocks it.
 * The text block is centred between the taskbar and space-24 above the fold,
 * which is where the 1440 mockup puts it (64, 330); at 375 it is centred below
 * the safe area.
 */
export function Hero() {
  return (
    <section
      id="top"
      aria-labelledby="hero-name"
      data-section="home"
      className="relative flex min-h-dvh flex-col justify-center px-4 pt-[env(safe-area-inset-top,0px)] md:px-16 md:pt-[calc(var(--space-6)+var(--space-12))] md:pb-24"
    >
      <div className="mx-auto w-full max-w-328">
        <div data-field-quiet className="flex flex-col gap-5 md:w-160 md:gap-6">
          <h1 id="hero-name" data-arrive className="type-hero">
            {site.name}
          </h1>
          <p data-arrive className="type-body-lg text-ink-2 md:max-w-105">
            {site.fact}
          </p>
          <div data-arrive className="flex gap-3 md:gap-6">
            <a href="#work" className="btn btn-primary max-md:h-12 max-md:flex-1">
              Work
            </a>
            <a href="#contact" className="btn btn-ghost max-md:h-12 max-md:flex-1">
              Get in touch
            </a>
          </div>
        </div>
      </div>
      <p aria-hidden className="eyebrow absolute bottom-10 left-16 hidden md:block">
        Scroll
      </p>
    </section>
  );
}
