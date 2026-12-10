import type { Ref, SVGProps } from "react";
import { MARK_APEX_M, MARK_BOX, MARK_STROKE, markPath } from "@/lib/mark";

interface MarkProps extends Omit<SVGProps<SVGSVGElement>, "viewBox" | "children" | "ref"> {
  /** The chevron's apex: 70 is the M (the default), 50 the flat S. */
  apex?: number;
  /** A name makes it an image; without one it is decoration. */
  title?: string;
  /** The path itself, for the bend (the only thing on the mark that animates). */
  pathRef?: Ref<SVGPathElement>;
}

/**
 * The seam mark. One inline path stroked in currentColor, so it takes the ink
 * of wherever it sits. Never an <img> in the interface, never the accent,
 * never set as type, never smaller than 16px.
 */
export function Mark({ apex = MARK_APEX_M, title, pathRef, ...svg }: MarkProps) {
  return (
    <svg
      viewBox={`0 0 ${MARK_BOX} ${MARK_BOX}`}
      focusable="false"
      {...(title ? { role: "img", "aria-label": title } : { "aria-hidden": true })}
      {...svg}
    >
      <path
        ref={pathRef}
        d={markPath(apex)}
        fill="none"
        stroke="currentColor"
        strokeWidth={MARK_STROKE}
        strokeLinejoin="miter"
        strokeLinecap="butt"
      />
    </svg>
  );
}
