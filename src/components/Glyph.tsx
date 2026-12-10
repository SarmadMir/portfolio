import type { SVGProps } from "react";

/**
 * The glyphs the mockups draw: a 20px box, 1.5px strokes, currentColor.
 * The icon set is undecided in the design system, so only these four exist;
 * nothing here is an icon library.
 */
const GLYPHS = {
  moon: <path d="M14.5 12.2A6 6 0 0 1 7.8 5.5a6 6 0 1 0 6.7 6.7Z" strokeLinejoin="round" />,
  sun: (
    <>
      <circle cx="10" cy="10" r="3.25" />
      <path
        d="M10 2.5 V4.5 M10 15.5 V17.5 M2.5 10 H4.5 M15.5 10 H17.5 M4.7 4.7 L6.1 6.1 M13.9 13.9 L15.3 15.3 M4.7 15.3 L6.1 13.9 M13.9 6.1 L15.3 4.7"
        strokeLinecap="round"
      />
    </>
  ),
  chevron: <path d="M5 8 L10 13 L15 8" strokeLinecap="round" strokeLinejoin="round" />,
  arrow: <path d="M7 13 L13 7 M8 7 H13 V12" strokeLinecap="round" strokeLinejoin="round" />,
} as const;

export type GlyphName = keyof typeof GLYPHS;

/** Always decoration: the control it sits in carries the name. */
export function Glyph({ name, ...svg }: { name: GlyphName } & Omit<SVGProps<SVGSVGElement>, "viewBox" | "children" | "name">) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.5} aria-hidden focusable="false" {...svg}>
      {GLYPHS[name]}
    </svg>
  );
}
