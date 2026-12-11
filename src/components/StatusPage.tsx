import type { ReactNode } from "react";
import { Mark } from "@/components/Mark";

/**
 * A page that stands on its own: the 404, the error boundary, the last-resort
 * error page. They render in the root layout without the taskbar or the field,
 * so this carries the mark, a title, one line and the way out.
 */
export function StatusPage({ title, children, actions }: { title: string; children: ReactNode; actions: ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-start justify-center gap-6 px-6 py-24 md:mx-auto md:w-full md:max-w-2xl md:px-0">
      <Mark className="size-12 text-ink" />
      <h1 className="type-title-1 text-ink">{title}</h1>
      <p className="type-body text-ink-2">{children}</p>
      <div className="flex flex-col gap-3 max-md:w-full md:flex-row md:gap-4">{actions}</div>
    </main>
  );
}
