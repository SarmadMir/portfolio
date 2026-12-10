import { site } from "@/config/site";

/** The home. Step 1 of the build: the name only; the shell and the sections follow. */
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col justify-center px-4 md:px-16">
      <h1 className="type-hero">{site.name}</h1>
    </main>
  );
}
