"use client";

import { useEffect } from "react";
import { StatusPage } from "@/components/StatusPage";
import { themeInitScript } from "@/lib/theme/theme";
import { fontVariables } from "@/styles/fonts";
import "./globals.css";

/**
 * The last resort: an error in the root layout itself (error.tsx sits below
 * it). It replaces the layout, so it brings its own document, styles, fonts
 * and the theme before first paint. A plain link, not the router's: the
 * router may be what failed.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en" className={`${fontVariables} antialiased`} suppressHydrationWarning>
      <head>
        <title>Something went wrong · Sarmad Mir</title>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <div className="relative z-(--z-desktop) flex min-h-dvh flex-col">
          <StatusPage
            title="Something went wrong"
            actions={
              <>
                <button type="button" onClick={() => retry()} className="btn btn-primary max-md:h-12">
                  Try again
                </button>
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                <a href="/" className="btn btn-ghost max-md:h-12">
                  Back to home
                </a>
              </>
            }
          >
            The page could not be shown. Try again, or go back to the home page.
          </StatusPage>
        </div>
      </body>
    </html>
  );
}
