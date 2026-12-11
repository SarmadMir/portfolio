"use client";

import Link from "next/link";
import { useEffect } from "react";
import { StatusPage } from "@/components/StatusPage";

/**
 * Catches anything a page throws below the root layout, so a page that was
 * readable as HTML is not replaced by a blank one. Retry asks Next to fetch
 * and render the segment again.
 */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <StatusPage
      title="Something went wrong"
      actions={
        <>
          <button type="button" onClick={() => retry()} className="btn btn-primary max-md:h-12">
            Try again
          </button>
          <Link href="/" className="btn btn-ghost max-md:h-12">
            Back to home
          </Link>
        </>
      }
    >
      The page could not be shown. Try again, or go back to the home page.
    </StatusPage>
  );
}
