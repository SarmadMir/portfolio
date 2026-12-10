import type { Metadata } from "next";
import Link from "next/link";
import { site } from "@/config/site";

export const metadata: Metadata = {
  // A layout's own title resets the root template for its pages, so the lab restates it.
  title: { default: "Lab", template: `%s · ${site.name}` },
  description: "Prototypes and the token reference. Not part of the site.",
  // Prototypes: never indexed, never in the sitemap (tests/lab.test.ts).
  robots: { index: false, follow: false },
};

const crumb = "transition-colors hover:text-ink";

export default function LabLayout({ children }: LayoutProps<"/lab">) {
  return (
    <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-8 px-4 py-12 md:px-16 md:py-16">
      <nav aria-label="Breadcrumb" className="flex gap-2 font-mono text-label text-ink-2 uppercase">
        <Link href="/" className={crumb}>
          Home
        </Link>
        <span aria-hidden>/</span>
        <Link href="/lab" className={crumb}>
          Lab
        </Link>
      </nav>
      {children}
    </main>
  );
}
