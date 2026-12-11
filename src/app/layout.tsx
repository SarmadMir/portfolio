import { siteMetadata } from "@/config/metadata";
import { bootInitScript } from "@/components/boot/session";
import { themeInitScript } from "@/lib/theme/theme";
import { fontVariables } from "@/styles/fonts";
import "./globals.css";
import { Providers } from "./providers";

export const metadata = siteMetadata;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the script below sets data-theme before React hydrates.
    <html lang="en" className={`${fontVariables} antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        {/* Once per session: marks <html> before first paint when the boot has been seen (the same mechanism as the theme). */}
        <script dangerouslySetInnerHTML={{ __html: bootInitScript }} />
        {/* Without JavaScript the boot cannot run, so its veil must not cover the page. */}
        <noscript>
          <style>{"[data-boot-veil]{display:none}"}</style>
        </noscript>
      </head>
      <body>
        <Providers>
          {/* Page content sits at z-desktop, above the shared canvas at z-field. */}
          <div className="relative z-(--z-desktop) flex min-h-dvh flex-col">{children}</div>
        </Providers>
      </body>
    </html>
  );
}
