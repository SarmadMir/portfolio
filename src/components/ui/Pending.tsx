import { Fragment } from "react";

/** Anything the copy writes in square brackets is pending content. */
const PENDING = /(\[[^\]]+\])/;

/**
 * Text with its [placeholder] parts set in ink-3, as the README asks: pending
 * content is shown as pending, never invented.
 */
export function Pending({ children }: { children: string }) {
  return (
    <>
      {children.split(PENDING).map((part, index) =>
        PENDING.test(part) ? (
          <span key={index} data-pending className="text-ink-3">
            {part}
          </span>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        ),
      )}
    </>
  );
}
