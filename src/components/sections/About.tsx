import { Pending } from "@/components/ui/Pending";
import { Transport } from "@/components/ui/Transport";
import { ABOUT } from "@/content/about";
import { Section } from "./Section";

/** The stand-in stroke from the mockup. It marks where the signature goes; it is not a signature. */
const SIGNATURE_STAND_IN =
  "M14 78 C 30 30, 58 22, 52 56 C 46 88, 22 92, 30 70 C 40 46, 78 40, 92 64 C 100 78, 108 50, 120 52 C 134 54, 126 82, 142 76 C 160 68, 158 40, 176 46 C 192 52, 182 84, 200 78 C 220 70, 214 38, 236 40 C 258 42, 248 86, 272 74 C 288 66, 296 52, 308 54";

/**
 * The bands that mark the render's frame until the GLB exists: the mockup's
 * own seeded stack (same generator, same seed), in stone tones.
 */
function frameBands(): { x: number; y: number; w: number; h: number; tone: number }[] {
  let seed = 5;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const bands = [];
  let y = 200;
  while (y < 640) {
    const h = 6 + Math.round(random() * 34);
    const w = 160 + Math.round(random() * 260);
    const offset = Math.round((random() - 0.5) * 90);
    bands.push({ x: 360 - w / 2 + offset, y, w, h, tone: Math.floor(random() * 4) });
    y += h + Math.round(random() * 6);
  }
  return bands;
}

const BAND_TONES = ["fill-surface-2", "fill-line", "fill-surface-2", "fill-ground"];

/**
 * About: the render and the signature (one portrait: the signature signs the
 * render), with Now and Listening as its text. One column until 1024px, two from there. Static states: the render's
 * frame around its placeholder, the signature drawn, the clip's poster frame,
 * the Listening strip at rest.
 */
export function About() {
  return (
    <Section id="about" title="About">
      <div className="mt-6 flex flex-col gap-8 md:mt-12 md:gap-12 lg:grid lg:grid-cols-[minmax(0,720fr)_minmax(0,512fr)] lg:items-start lg:gap-20">
        <div
          role="img"
          aria-label="Placeholder for the 3D self-render"
          data-render
          data-reveal="open"
          data-parallax="-0.3"
          className="stone relative aspect-343/320 overflow-hidden rounded-lg shadow-stone md:aspect-3/2 lg:aspect-18/19"
        >
          <svg aria-hidden viewBox="0 0 720 760" preserveAspectRatio="xMidYMid meet" className="absolute inset-0 size-full">
            {frameBands().map((band) => (
              <rect key={band.y} x={band.x} y={band.y} width={band.w} height={band.h} className={BAND_TONES[band.tone]} />
            ))}
          </svg>
          <p className="type-small absolute top-4 right-4 left-4 md:top-6 md:right-6 md:left-6">
            <Pending>{ABOUT.render}</Pending>
          </p>
          <p className="eyebrow absolute bottom-4 left-4 md:bottom-6 md:left-6">
            Drag to turn<span className="hidden md:inline"> · ← →</span>
          </p>
        </div>

        <div data-reveal-stagger data-field-quiet className="flex flex-col gap-8">
          <p className="type-body-lg">
            <Pending>{ABOUT.facts}</Pending>
          </p>

          <div className="flex flex-col gap-2">
            <svg role="img" aria-label="Placeholder signature" data-signature viewBox="0 0 320 110" className="block h-auto w-70 max-w-full md:w-80">
              <path d={SIGNATURE_STAND_IN} pathLength={1} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <p className="type-small">
              <Pending>{ABOUT.signature}</Pending>
            </p>
          </div>

          <div className="flex flex-col gap-4 border-t border-line pt-4">
            <h3 className="eyebrow">Now</h3>
            <ul className="flex flex-col gap-4">
              {ABOUT.now.map((item, index) => (
                <li key={index} className="grid grid-cols-[72px_minmax(0,1fr)] items-baseline gap-3 md:grid-cols-[96px_minmax(0,1fr)] md:gap-4">
                  <span className="type-label text-ink-2 tabular-nums">
                    <Pending>{item.date}</Pending>
                  </span>
                  <div className="flex flex-col gap-1">
                    <span className="type-body">
                      <Pending>{item.title}</Pending>
                    </span>
                    <span className="type-small text-ink-2">
                      <Pending>{item.body}</Pending>
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="mt-8 flex flex-col gap-8 md:mt-20 md:gap-12 lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-20">
        <figure data-reveal className="flex flex-col gap-4">
          <div data-clip className="stone relative aspect-video overflow-hidden rounded-md [--stone:var(--surface-2)]">
            <p className="type-small absolute inset-x-4 top-0 bottom-14 flex items-center justify-center text-center">
              <Pending>{ABOUT.clip.media}</Pending>
            </p>
            <Transport className="absolute inset-x-2 bottom-1 md:inset-x-4 md:bottom-4" />
          </div>
          <figcaption data-field-quiet className="flex flex-col gap-2">
            <span className="type-title-3">{ABOUT.clip.title}</span>
            <span className="type-small text-ink-2">
              <Pending>{ABOUT.clip.note}</Pending>
            </span>
          </figcaption>
        </figure>

        <div data-reveal-stagger data-field-quiet className="flex flex-col gap-4">
          <h3 className="eyebrow">Listening</h3>
          <div data-listening className="stone ring-line flex items-center gap-3 rounded-md p-3 md:gap-4">
            <div aria-hidden className="size-12 shrink-0 rounded-sm bg-surface-2" />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="type-small">
                <Pending>{ABOUT.listening.track}</Pending>
              </span>
              <span className="type-small text-ink-2">
                <Pending>{ABOUT.listening.artist}</Pending>
              </span>
            </div>
          </div>
          <p className="type-small text-ink-3">From Spotify. When nothing is playing, the last track and when it played.</p>
        </div>
      </div>
    </Section>
  );
}
