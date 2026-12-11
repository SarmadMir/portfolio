import type { ReactNode } from "react";

/**
 * A section of the home page: its anchor, its one-word title, its content.
 * Inner top padding is space-16 at 1440 and space-12 at 375; the page lays the
 * sections out space-24 apart. scroll-margin puts a section's title 120px down
 * when the taskbar brings the visitor to it, as the mockups frame it.
 */
export function Section({
  id,
  title,
  titleClassName = "",
  children,
}: {
  id: string;
  title: string;
  /** For Work, whose title is docked in the pill on the wide frame and not drawn on the stage. */
  titleClassName?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} data-section={id} className="scroll-mt-14 px-4 pt-12 md:px-16 md:pt-16">
      <div className="mx-auto w-full max-w-328">
        <h2 id={`${id}-title`} data-section-title className={`type-title-1 md:h-12 ${titleClassName}`}>
          {title}
        </h2>
        {children}
      </div>
    </section>
  );
}
