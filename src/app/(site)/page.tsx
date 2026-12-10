import { NAV, site } from "@/config/site";

/** The home. Step 2 of the build: the shell around section stubs; the sections follow. */
export default function Home() {
  return (
    <main id="main" className="flex flex-1 flex-col">
      <section id="top" aria-label={site.name} className="flex min-h-dvh flex-col justify-center px-4 md:px-16">
        <h1 className="type-hero">{site.name}</h1>
      </section>
      {NAV.filter((item) => item.id !== "home").map((item) => (
        <section key={item.id} id={item.anchor} aria-labelledby={`${item.anchor}-title`} className="min-h-dvh px-4 pt-12 md:px-16 md:pt-16">
          <h2 id={`${item.anchor}-title`} className="type-title-1">
            {item.label}
          </h2>
        </section>
      ))}
    </main>
  );
}
