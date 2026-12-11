import type { Metadata } from "next";
import { Choreography } from "@/components/motion/Choreography";
import { About } from "@/components/sections/About";
import { Contact } from "@/components/sections/Contact";
import { Hero } from "@/components/sections/Hero";
import { Play } from "@/components/sections/Play";
import { Work } from "@/components/sections/Work";
import { site } from "@/config/site";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

const person = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: site.name,
  jobTitle: site.role,
  url: site.url,
  sameAs: [site.links.github, site.links.linkedin],
};

/**
 * The home: one arc in five sections (who he is and what runs now, what was
 * built, what else he makes, how to reach him), space-24 apart. Each section
 * is drawn here in its static state; Choreography layers the motion over them.
 */
export default function Home() {
  return (
    // Bottom padding clears the bottom bar (space-6 up, 56px tall) with 24px to spare, plus the device's safe area, which lifts the bar too.
    <main id="main" className="flex flex-1 flex-col gap-24 pb-[calc(var(--spacing)*26+env(safe-area-inset-bottom,0px))] md:pb-24">
      <Hero />
      {/* No Suspense around these: a boundary makes the server send the section hidden and swap it in by script, and the page must read whole without one. */}
      <About />
      <Work />
      <Play />
      <Contact />
      <Choreography />
      <script
        type="application/ld+json"
        // Static, build-time data from src/config/site.ts; no user input reaches this.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(person).replace(/</g, "\\u003c") }}
      />
    </main>
  );
}
