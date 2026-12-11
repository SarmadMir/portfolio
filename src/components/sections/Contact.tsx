import { Mark } from "@/components/Mark";
import { Pending } from "@/components/ui/Pending";
import { site } from "@/config/site";
import { qrModules } from "@/lib/qr";
import { ContactForm } from "./ContactForm";
import { Section } from "./Section";

const LINKS = [
  { label: "GitHub", href: site.links.github },
  { label: "LinkedIn", href: site.links.linkedin },
  { label: "Ask ChatGPT who I am", href: site.links.chatgpt },
] as const;

/** The QR for the site, drawn as one path of unit squares. Always basalt on limestone, whatever the theme, so any phone reads it. */
function Qr() {
  const modules = qrModules(site.url);
  const d = modules.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))).join("");
  return (
    <svg
      role="img"
      aria-label={`QR code for ${site.domain}`}
      viewBox={`0 0 ${modules.length} ${modules.length}`}
      shapeRendering="crispEdges"
      className="block size-25 fill-ink @min-[32rem]:size-37.5"
    >
      <path d={d} />
    </svg>
  );
}

/**
 * Contact: the card (a stone slab at business-card ratio, 7:4, with a real QR),
 * Save contact and Copy email, the form, the direct links. The card does not
 * flip; under a mouse on the wide frame it leans a few degrees towards the
 * pointer (motion/tilt.ts). Send is the screen's one bronze fill.
 * The card is sized by the room its column gives it, not by the screen: the
 * narrow column of the first two-column frame (1024) gets the phone's card.
 */
export function Contact() {
  return (
    <Section id="contact" title="Contact">
      <div data-fold className="mt-6 flex flex-col gap-10 md:mt-8 md:gap-12 lg:grid lg:grid-cols-2 lg:items-start lg:gap-24">
        <div className="@container flex flex-col gap-4 md:gap-8">
          <div
            role="group"
            aria-label="Business card"
            data-card
            data-reveal="open"
            className="stone flex aspect-7/4 w-full max-w-140 justify-between gap-4 overflow-hidden rounded-lg p-5 shadow-stone @min-[32rem]:p-8"
          >
            <div className="flex min-w-0 flex-1 flex-col justify-between">
              <Mark className="block size-6 shrink-0 @min-[32rem]:size-8" />
              <div className="flex flex-col gap-1">
                <span className="type-title-3 @min-[32rem]:type-title-2">{site.name}</span>
                <span className="type-small text-ink-2">{site.role}</span>
              </div>
              <div className="type-code flex flex-col text-ink-2">
                <span>
                  <Pending>[placeholder: email]</Pending>
                </span>
                <span>{site.domain}</span>
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-center justify-center gap-2 @min-[32rem]:gap-3">
              <div className="rounded-sm shadow-[0_0_0_1px_var(--line-strong)]">
                <div data-theme="light" className="rounded-sm bg-ground p-2 @min-[32rem]:p-4">
                  <Qr />
                </div>
              </div>
              <span className="eyebrow">Scan for the site</span>
            </div>
          </div>

          <div data-reveal data-field-quiet className="flex flex-col gap-2 md:flex-row md:items-center md:gap-4">
            <div className="flex gap-3 md:gap-4">
              <a href={site.vcard} download className="btn btn-ghost max-md:h-12 max-md:flex-1">
                Save contact
              </a>
              {/* The address is not supplied yet, so there is nothing to copy. */}
              <button type="button" disabled className="btn btn-ghost max-md:h-12 max-md:flex-1">
                Copy email
              </button>
            </div>
            <span className="type-label text-ink-2">vCard · .vcf</span>
          </div>
        </div>

        <div data-reveal data-field-quiet className="flex flex-col gap-4">
          <ContactForm />
          <ul className="mt-2 flex flex-wrap gap-x-6 border-t border-line pt-4 md:mt-4 md:gap-x-8 md:pt-6">
            {LINKS.map((link) => (
              <li key={link.label}>
                <a
                  href={link.href}
                  target="_blank"
                  rel="noreferrer me"
                  className="type-small inline-flex min-h-12 items-center text-accent-text transition-colors hover:text-ink md:min-h-6"
                >
                  {link.label} <span aria-hidden>&nbsp;↗</span>
                  <span className="sr-only">, opens in a new tab</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Section>
  );
}
